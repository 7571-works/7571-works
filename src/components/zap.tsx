"use client";
import { tokenLabel } from "@/lib/token-labels";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Zap, ArrowRight, Check, RefreshCw } from "lucide-react";
import { useMarkets, fetchJson, useLocal } from "@/hooks/data";
import { daysRemaining, pct, fromRaw } from "@/lib/analytics";
import { TOKENS } from "@/lib/solana";
import type { ZapPlan } from "@/lib/zap";
import type { Receipt } from "@/lib/confirmation";
import { SwapPanel } from "./swap";
import { Panel, State } from "./ui";
import { TokenIcon } from "./token-icon";

type Progress = {
  plan: ZapPlan;
  fundingSignature: string;
  yieldSignature: string;
};
type ZapDefaults = {
  initialVault?: string;
  initialAmount?: string;
  initialFunding?: string;
  fromLadder?: boolean;
};
export function ZapPage({
  initialVault,
  initialAmount,
  initialFunding,
  fromLadder,
}: ZapDefaults) {
  const { publicKey } = useWallet();
  return (
    <ZapFlow
      key={[
        publicKey?.toBase58() || "browse",
        initialVault,
        initialAmount,
        initialFunding,
      ].join(":")}
      initialAmount={initialAmount}
      initialFunding={initialFunding}
      fromLadder={fromLadder}
      initialVault={initialVault}
      wallet={publicKey?.toBase58()}
    />
  );
}
function ZapFlow({
  wallet,
  initialVault,
  initialAmount,
  initialFunding,
  fromLadder,
}: ZapDefaults & { wallet?: string }) {
  const markets = useMarkets();
  const query = useQueryClient();
  const active = (markets.data?.markets || []).filter(
    (m) => daysRemaining(m.maturityDateUnixTs) > 0 && m.tickSpace != null,
  );
  const [vault, setVault] = useState(initialVault || "");
  const [kind, setKind] = useState<"PT" | "YT">("PT");
  const [inputMint, setInputMint] = useState(
    TOKENS.some((t) => t.mint === initialFunding)
      ? initialFunding!
      : TOKENS[0].mint,
  );
  const [amount, setAmount] = useState(
    initialAmount &&
      /^\d+(\.\d+)?$/.test(initialAmount) &&
      initialAmount.length <= 40
      ? initialAmount
      : "",
  );
  const [slippage] = useLocal("works-7571-slippage", 50);
  const [plan, setPlan] = useState<ZapPlan | null>(null);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fundingSignature, setFundingSignature] = useState("");
  const [yieldSignature, setYieldSignature] = useState("");
  const alive = useRef(true);
  const lock = useRef(false);
  const selected =
    active.find((m) => m.vaultAddress === vault) ||
    (!vault ? active[0] : undefined);
  const market = markets.data?.markets.find(
    (m) => m.vaultAddress === (plan?.vault || selected?.vaultAddress),
  );
  const storageKey = wallet ? "works-7571-zap-v1:" + wallet : null;
  useEffect(() => {
    alive.current = true;
    // A submitted leg survives reloads. Never silently restart a completed swap.
    if (storageKey) {
      try {
        const saved = JSON.parse(
          sessionStorage.getItem(storageKey) || "null",
        ) as Progress | null;
        if (
          saved?.plan?.vault &&
          saved.plan.settlement?.mint &&
          /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(
            saved.fundingSignature || saved.yieldSignature,
          )
        ) {
          setPlan(saved.plan);
          setStarted(true);
          setFundingSignature(saved.fundingSignature);
          setYieldSignature(saved.yieldSignature);
        }
      } catch {
        /* Storage is optional; onchain balances remain available. */
      }
    }
    return () => {
      alive.current = false;
    };
  }, [storageKey]);
  function record(funding: string, purchased: string) {
    if (!alive.current || !plan) return;
    setBusy(false);
    setFundingSignature(funding);
    setYieldSignature(purchased);
    if (storageKey) {
      try {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({
            plan,
            fundingSignature: funding,
            yieldSignature: purchased,
          }),
        );
      } catch {
        /* No transaction is retried because storage failed. */
      }
    }
  }
  const receipt = useQuery({
    queryKey: ["zap-receipt", wallet, fundingSignature, plan?.vault],
    enabled: !!wallet && !!fundingSignature && !!plan && !yieldSignature,
    retry: false,
    queryFn: () =>
      fetchJson<{ amount: string; settlement: ZapPlan["settlement"] }>(
        "/api/zap/receipt",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            wallet,
            signature: fundingSignature,
            vault: plan!.vault,
          }),
        },
      ),
  });
  const finished = useQuery({
    queryKey: ["zap-finished", yieldSignature],
    enabled: !!yieldSignature,
    retry: false,
    queryFn: () =>
      fetchJson<Receipt>("/api/transaction?signature=" + yieldSignature),
    refetchInterval: (q) =>
      q.state.data?.err ||
      ["confirmed", "finalized"].includes(
        q.state.data?.confirmationStatus || "",
      )
        ? false
        : 4000,
  });
  const complete =
    !!yieldSignature &&
    !finished.data?.err &&
    ["confirmed", "finalized"].includes(
      finished.data?.confirmationStatus || "",
    );
  useEffect(() => {
    if (!complete) return;
    void query.invalidateQueries({ queryKey: ["portfolio"] });
    void query.invalidateQueries({ queryKey: ["positions"] });
  }, [complete, query]);
  function reset() {
    setPlan(null);
    setStarted(false);
    setFundingSignature("");
    setYieldSignature("");
    setError("");
    if (storageKey) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
    }
  }
  async function preview() {
    if (!selected || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setPlan(null);
    try {
      const next = await fetchJson<ZapPlan>("/api/zap/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vault: selected.vaultAddress,
          kind,
          inputMint,
          amount,
          slippageBps: slippage,
        }),
      });
      if (alive.current) setPlan(next);
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Route unavailable.");
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const readyForYield =
    started && plan && (!plan.swapRequired || !!receipt.data);
  return (
    <div className="zap-page">
      {fromLadder && (
        <Link className="button" href="/income-ladder">
          ← Back to Allocation Matrix
        </Link>
      )}
      <section className="zap-hero">
        <span className="zap-eyebrow">
          <Zap size={16} /> CAPITAL COMPOSER
        </span>
        <h1>
          Compose your route.
          <br />
          <span>Approve each step.</span>
        </h1>
        <p>
          Set your funding asset. Choose a market allocation.
          <br />
          Review the swap and position entry as a connected execution flow.
        </p>
        <div className="zap-chips">
          <span>Jupiter routing</span>
          <span>Exponent yield</span>
          <span>Your wallet, your approval</span>
        </div>
      </section>
      <div className="zap-layout">
        <div>
          <Panel title="Configure your operation" action={<Zap size={19} />}>
            {!started ? (
              <>
                <div className="tabs small">
                  <button
                    disabled={busy}
                    className={kind === "PT" ? "active" : ""}
                    onClick={() => {
                      setKind("PT");
                      setPlan(null);
                    }}
                  >
                    Fixed yield · Principal
                  </button>
                  <button
                    disabled={busy}
                    className={kind === "YT" ? "active" : ""}
                    onClick={() => {
                      setKind("YT");
                      setPlan(null);
                    }}
                  >
                    Future yield · Yield Rights
                  </button>
                </div>
                <div className="two-col">
                  <label>
                    Pay with
                    <select
                      value={inputMint}
                      disabled={busy}
                      onChange={(e) => {
                        setInputMint(e.target.value);
                        setPlan(null);
                      }}
                    >
                      {TOKENS.map((t) => (
                        <option value={t.mint} key={t.mint}>
                          {t.symbol}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Amount
                    <input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={amount}
                      disabled={busy}
                      onChange={(e) => {
                        setAmount(e.target.value);
                        setPlan(null);
                      }}
                    />
                  </label>
                </div>
                <label>
                  Yield market
                  <select
                    value={selected?.vaultAddress || ""}
                    disabled={busy || !active.length}
                    onChange={(e) => {
                      setVault(e.target.value);
                      setPlan(null);
                    }}
                  >
                    {!active.length && (
                      <option value="">
                        {markets.isPending
                          ? "Reading market routes…"
                          : "No active markets"}
                      </option>
                    )}
                    {active.map((m) => (
                      <option value={m.vaultAddress} key={m.vaultAddress}>
                        {m.tokenName} ·{" "}
                        {new Date(
                          m.maturityDateUnixTs * 1000,
                        ).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          timeZone: "UTC",
                        })}{" "}
                        · {pct(m.impliedApy)} fixed APY
                      </option>
                    ))}
                  </select>
                </label>
                {markets.isError && (
                  <State
                    title="Market routes unavailable"
                    detail={markets.error.message}
                    retry={() => markets.refetch()}
                  />
                )}
                {selected && (
                  <div className="zap-market">
                    <TokenIcon
                      mint={selected.underlyingAsset.mint}
                      name={selected.tokenName}
                    />
                    <div>
                      <strong>{selected.tokenName}</strong>
                      <small>
                        {kind === "PT"
                          ? "Principal claim at maturity"
                          : "Future yield until maturity"}
                      </small>
                    </div>
                    <b>
                      {pct(
                        kind === "PT"
                          ? selected.impliedApy
                          : selected.underlyingApy,
                      )}
                      <small>
                        {kind === "PT"
                          ? "indicative fixed APY"
                          : "underlying APY"}
                      </small>
                    </b>
                  </div>
                )}
                <button
                  className="primary full"
                  disabled={busy || !amount || !selected}
                  onClick={preview}
                >
                  {busy ? "Finding your route…" : "Preview Zap"}
                  <ArrowRight size={17} />
                </button>
                {error && (
                  <p role="alert" className="notice">
                    {error}
                  </p>
                )}
              </>
            ) : (
              <div className="zap-market">
                <TokenIcon
                  mint={plan?.input.mint}
                  name={plan?.input.symbol || ""}
                />
                <div>
                  <strong>
                    {plan?.amount} {plan?.input.symbol}
                  </strong>
                  <small>
                    To {tokenLabel(plan?.kind)} ·{" "}
                    {market?.tokenName || "selected yield market"}
                  </small>
                </div>
                <span className="badge">
                  {complete ? "Complete" : "In progress"}
                </span>
              </div>
            )}
          </Panel>
          {started &&
            plan &&
            !fundingSignature &&
            plan.swapRequired &&
            !yieldSignature && (
              <SwapPanel
                key="funding"
                initialAmount={plan.amount}
                lockAmount
                lockedSwap={{ input: plan.input, output: plan.settlement }}
                onBusy={setBusy}
                onSubmitted={(sig) => record(sig, "")}
                controls={
                  <p className="zap-step-label">01 / Fund the position</p>
                }
              />
            )}
          {fundingSignature && !yieldSignature && (
            <Panel
              title={
                receipt.data ? "Funding confirmed" : "Check funding receipt"
              }
            >
              <p>
                {receipt.data
                  ? `${receipt.data.amount} ${receipt.data.settlement.symbol} received. Your yield purchase uses this receipt, excluding existing wallet balances.`
                  : "Your swap has been submitted. Verify the receipt to continue without repeating it."}
              </p>
              <a
                className="text-link"
                href={`https://solscan.io/tx/${fundingSignature}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                View swap receipt ↗
              </a>
              {!receipt.data && (
                <>
                  <button
                    className="full"
                    disabled={receipt.isFetching}
                    onClick={() => receipt.refetch()}
                  >
                    <RefreshCw size={15} />
                    {receipt.isFetching
                      ? "Checking receipt…"
                      : "Check receipt and continue"}
                  </button>
                  {receipt.error && (
                    <p role="status">{receipt.error.message}</p>
                  )}
                </>
              )}
            </Panel>
          )}
          {readyForYield && market && !yieldSignature && (
            <SwapPanel
              key={receipt.data?.amount || "direct"}
              initialAmount={receipt.data?.amount || plan!.settlementAmount}
              lockAmount
              yieldTrade={{ market, kind: plan!.kind, side: "Buy" }}
              onBusy={setBusy}
              onSubmitted={(sig) => record(fundingSignature, sig)}
              controls={
                <p className="zap-step-label">
                  {plan!.swapRequired ? "02" : "01"} / Buy your yield position
                </p>
              }
            />
          )}
          {started && plan && !market && (
            <State
              title="Selected market unavailable"
              detail="Your tokens remain in your wallet. Refresh market discovery or open the vault to manage the position."
              retry={() => markets.refetch()}
            />
          )}
          {yieldSignature && (
            <Panel
              title={
                complete
                  ? "Zap complete"
                  : finished.data?.err
                    ? "Yield purchase failed"
                    : "Yield purchase submitted"
              }
            >
              {complete ? (
                <p className="zap-success">
                  <Check size={20} /> Your {tokenLabel(plan?.kind)} position is confirmed on
                  Solana.
                </p>
              ) : (
                <p>
                  {finished.data?.err
                    ? "The yield transaction failed onchain. Your settlement tokens remain in your wallet; retry only the yield purchase."
                    : "Waiting for onchain confirmation. Keep this receipt; do not submit another purchase."}
                </p>
              )}
              <a
                className="text-link"
                href={`https://solscan.io/tx/${yieldSignature}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                View yield receipt ↗
              </a>
              {!!finished.data?.err && (
                <button
                  className="full"
                  onClick={() => record(fundingSignature, "")}
                >
                  Retry yield purchase
                </button>
              )}
              {!complete && !finished.data?.err && (
                <button className="full" onClick={() => finished.refetch()}>
                  Check confirmation
                </button>
              )}
              {complete && (
                <Link href="/portfolio" className="primary button full">
                  View your position <ArrowRight size={17} />
                </Link>
              )}
            </Panel>
          )}
          {started && !busy && (
            <button className="full" onClick={reset}>
              {complete ? "Build another Zap" : "Leave this flow"}
            </button>
          )}
        </div>
        <aside>
          <Panel
            title="Execution path"
            action={<span className="badge">SOLANA</span>}
          >
            <ol className="zap-route">
              <li>
                <span>1</span>
                <div>
                  <strong>
                    {plan
                      ? `${plan.amount} ${plan.input.symbol}`
                      : "Choose SOL or USDC"}
                  </strong>
                  <small>Your starting asset</small>
                </div>
              </li>
              <li>
                <span>
                  {fundingSignature && receipt.data ? <Check size={16} /> : "2"}
                </span>
                <div>
                  <strong>
                    {plan
                      ? plan.swapRequired
                        ? `Swap to ${plan.settlement.symbol}`
                        : "Direct entry · no swap needed"
                      : "Find the settlement asset"}
                  </strong>
                  <small>
                    {plan?.swapRequired
                      ? "Jupiter routes the funding swap"
                      : "Onchain market validation"}
                  </small>
                </div>
              </li>
              <li>
                <span>{complete ? <Check size={16} /> : "3"}</span>
                <div>
                  <strong>
                    {plan
                      ? `${tokenLabel(plan.kind)} · ${market?.tokenName || "Yield position"}`
                      : "Enter your yield position"}
                  </strong>
                  <small>Exponent CLMM execution</small>
                </div>
              </li>
            </ol>
            {plan && (
              <>
                <dl className="details">
                  <div>
                    <dt>Estimated position</dt>
                    <dd>
                      {fromRaw(plan.expectedOutput, plan.outputDecimals)}{" "}
                      {tokenLabel(plan.kind)}
                    </dd>
                  </div>
                  <div>
                    <dt>Preview minimum*</dt>
                    <dd>
                      {fromRaw(plan.minimumOutput, plan.outputDecimals)}{" "}
                      {tokenLabel(plan.kind)}
                    </dd>
                  </div>
                  <div>
                    <dt>Slippage per leg</dt>
                    <dd>{plan.slippageBps / 100}%</dd>
                  </div>
                  <div>
                    <dt>Swap price impact</dt>
                    <dd>
                      {plan.swapRequired
                        ? plan.swapImpact != null
                          ? `${plan.swapImpact}%`
                          : "Shown in executable quote"
                        : "No swap"}
                    </dd>
                  </div>
                  <div>
                    <dt>Trading fees</dt>
                    <dd>Included in quoted outputs</dd>
                  </div>
                  <div>
                    <dt>Network fees / rent</dt>
                    <dd>Extra SOL · reviewed per leg</dd>
                  </div>
                  <div>
                    <dt>Wallet approvals</dt>
                    <dd>
                      {plan.swapRequired
                        ? "2 sequential transactions"
                        : "1 transaction"}
                    </dd>
                  </div>
                </dl>
                <p className="footnote">
                  *Indicative route preview, not a combined minimum-output
                  guarantee. Each leg is freshly quoted and simulated before
                  approval. Rates can change between steps.
                </p>
                {!started && (
                  <button
                    className="primary full"
                    disabled={busy}
                    onClick={() => setStarted(true)}
                  >
                    Continue with this route <ArrowRight size={17} />
                  </button>
                )}
              </>
            )}
            {!plan && (
              <p className="muted">
                Preview the complete route before moving funds. Unsupported
                assets and unavailable routes are filtered by onchain checks.
              </p>
            )}
          </Panel>
          <div className="zap-explainer">
            <h3>One flow. You stay in control.</h3>
            <p>
              Approve each transaction in your wallet. If the yield purchase
              cannot complete, the swapped tokens stay in your wallet for retry
              or withdrawal.
            </p>
            <p>
              {(plan?.kind || kind) === "YT"
                ? "Yield Rights provide exposure to future yield and can lose their full purchase value at expiry."
                : "Principal represents a principal claim at maturity. Returns depend on the underlying asset and protocol."}
            </p>
            <Link href="/settings">Slippage settings ↗</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

