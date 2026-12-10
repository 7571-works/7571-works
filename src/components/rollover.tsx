"use client";
import { tokenLabel } from "@/lib/token-labels";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Repeat2, Check, Clock3 } from "lucide-react";
import { fetchJson, useMarkets, usePortfolio, useLocal } from "@/hooks/data";
import { daysRemaining, fromRaw, pct } from "@/lib/analytics";
import {
  rolloverTargets,
  rolloverSignature,
  type RolloverPlan,
} from "@/lib/rollover";
import type { Receipt } from "@/lib/confirmation";
import { Panel, State, RiskNote } from "./ui";
import { WalletButton } from "./shell";

type Progress = {
  plan: RolloverPlan;
  exit: string;
  enter: string;
  exitExpiry?: number;
  enterExpiry?: number;
};
type Order = {
  lastValidBlockHeight: number;
  transaction: string;
  authorization: string;
  expiresAt: number;
  changes: { symbol: string; amount: string; decimals: number }[];
  note?: string;
  mode: "redeem" | "sell";
};
const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
function friendly(error: unknown) {
  const message =
    error instanceof Error ? error.message : "Unable to prepare this rollover.";
  return /ExchangeRateChangeTooLarge/i.test(message)
    ? "The vault’s exchange-rate safeguard blocked this route. Choose another market."
    : message.length > 300
      ? "This route could not be prepared. Check balances and try another compatible market."
      : message;
}
export function RolloverEngine({ initialSource }: { initialSource?: string }) {
  const { publicKey } = useWallet();
  return (
    <RolloverFlow
      key={(publicKey?.toBase58() || "browse") + (initialSource || "")}
      wallet={publicKey?.toBase58()}
      initialSource={initialSource}
    />
  );
}
function RolloverFlow({
  wallet,
  initialSource,
}: {
  wallet?: string;
  initialSource?: string;
}) {
  const markets = useMarkets(),
    portfolio = usePortfolio(),
    query = useQueryClient();
  const [source, setSource] = useState(initialSource || "");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("");
  const [custom, setCustom] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true),
    lock = useRef(false);
  const storageKey = wallet ? "works-7571-rollover-v1:" + wallet : null;
  useEffect(() => {
    alive.current = true;
    try {
      const saved = storageKey && sessionStorage.getItem(storageKey);
      if (saved) {
        const value = JSON.parse(saved) as Progress;
        if (
          value.plan?.source &&
          value.plan.target &&
          /^\d+(\.\d+)?$/.test(value.plan.amount) &&
          typeof value.exit === "string" &&
          typeof value.enter === "string"
        )
          setProgress(value);
      }
    } catch {
      setError(
        "Saved progress could not be read. Review your wallet activity before starting another rollover.",
      );
    }
    setRestored(true);
    return () => {
      alive.current = false;
    };
  }, [storageKey]);
  function save(next: Progress) {
    if (!alive.current)
      throw Error("Wallet or page changed. Nothing submitted.");
    // Persist before broadcasting. A storage failure must stop the submission.
    if (storageKey) sessionStorage.setItem(storageKey, JSON.stringify(next));
    setProgress(next);
  }
  const all = markets.data?.markets || [];
  const sourceMarket = all.find((m) => m.vaultAddress === source);
  const destinations = rolloverTargets(all, sourceMarket);
  const targetMarket = all.find(
    (m) => m.vaultAddress === (progress?.plan.target || target),
  );
  const selectedSource = all.find(
    (m) => m.vaultAddress === (progress?.plan.source || source),
  );
  const holdings = new Map<string, bigint>();
  portfolio.data?.tokens.forEach((t) =>
    holdings.set(t.mint, (holdings.get(t.mint) || 0n) + BigInt(t.amount)),
  );
  const sourceMarkets = [...all].sort(
    (a, b) =>
      Number((holdings.get(b.ptMint) || 0n) > 0n) -
        Number((holdings.get(a.ptMint) || 0n) > 0n) ||
      a.maturityDateUnixTs - b.maturityDateUnixTs,
  );
  const maturedCount = sourceMarkets.filter(
    (m) =>
      daysRemaining(m.maturityDateUnixTs) === 0 &&
      (holdings.get(m.ptMint) || 0n) > 0n,
  ).length;
  function statusQuery(stage: "exit" | "enter") {
    const signature = progress?.[stage];
    return {
      queryKey: ["rollover-status", signature],
      enabled: !!signature,
      queryFn: () =>
        fetchJson<Receipt>(
          "/api/rollover/status?" +
            new URLSearchParams({
              signature: signature!,
              expiry: String(
                progress?.[stage === "exit" ? "exitExpiry" : "enterExpiry"] ||
                  0,
              ),
            }),
        ),
      retry: false,
      refetchInterval: (q: { state: { data?: Receipt } }) =>
        q.state.data?.err != null ||
        ["confirmed", "finalized"].includes(
          q.state.data?.confirmationStatus || "",
        )
          ? (false as const)
          : 5000,
    };
  }
  const exitStatus = useQuery(statusQuery("exit"));
  const enterStatus = useQuery(statusQuery("enter"));
  const exitConfirmed =
    !!progress?.exit &&
    exitStatus.data?.err == null &&
    ["confirmed", "finalized"].includes(
      exitStatus.data?.confirmationStatus || "",
    );
  const complete =
    !!progress?.enter &&
    enterStatus.data?.err == null &&
    ["confirmed", "finalized"].includes(
      enterStatus.data?.confirmationStatus || "",
    );
  const proceeds = useQuery({
    queryKey: [
      "rollover-proceeds",
      wallet,
      progress?.exit,
      progress?.plan.source,
    ],
    enabled: !!wallet && exitConfirmed,
    retry: false,
    queryFn: () =>
      fetchJson<{ amount: string; settlement: RolloverPlan["settlement"] }>(
        "/api/rollover/receipt",
        post({ ...progress!.plan, wallet, signature: progress!.exit }),
      ),
  });
  useEffect(() => {
    if (complete || exitConfirmed) {
      void query.invalidateQueries({ queryKey: ["portfolio"] });
      void query.invalidateQueries({ queryKey: ["positions"] });
    }
  }, [complete, exitConfirmed, query]);
  async function prepare() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const plan = await fetchJson<RolloverPlan>(
        "/api/rollover/plan",
        post({ source, target, amount }),
      );
      if (alive.current) save({ plan, exit: "", enter: "" });
    } catch (e) {
      if (alive.current) setError(friendly(e));
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function reset() {
    if (storageKey) sessionStorage.removeItem(storageKey);
    setProgress(null);
    setError("");
  }
  return (
    <div className="rollover-page">
      <header className="rollover-hero">
        <span className="radar-eyebrow">
          <Repeat2 size={17} /> MATURITY RELAY
        </span>
        <h1>
          Reallocate with intent.
          <br />
          <span>Control the next step.</span>
        </h1>
        <p>
          Sequence an exit and a new market entry. Confirm settlement, review the destination quote and approve the next allocation.
        </p>
        <div className="zap-chips">
          <span>Maturity redemption</span>
          <span>Early Principal exits</span>
          <span>Wallet-approved reinvestment</span>
        </div>
      </header>
      <div className="radar-summary">
        <div>
          <span>Markets available</span>
          <strong>{destinations.length}</strong>
        </div>
        <div>
          <span>Your matured Principal markets</span>
          <strong>
            {!wallet
              ? "Connect wallet"
              : portfolio.isPending
                ? "Loading…"
                : portfolio.isError
                  ? "Unavailable"
                  : maturedCount}
          </strong>
        </div>
        <div>
          <span>Execution</span>
          <strong>2 approved steps</strong>
        </div>
      </div>
      <div className="rollover-layout">
        <div>
          {!restored ? (
            <State title="Restoring rollover progress…" />
          ) : !progress ? (
            <Panel title="Configure a position migration">
              <label>
                Source Principal market
                <select
                  value={custom ? "custom" : source}
                  disabled={busy}
                  onChange={(e) => {
                    setCustom(e.target.value === "custom");
                    setSource(
                      e.target.value === "custom" ? "" : e.target.value,
                    );
                    setTarget("");
                  }}
                >
                  <option value="">Choose your current position</option>
                  {sourceMarkets.map((m) => (
                    <option key={m.vaultAddress} value={m.vaultAddress}>
                      {m.tokenName} ·{" "}
                      {daysRemaining(m.maturityDateUnixTs) === 0
                        ? "Matured"
                        : `${Math.ceil(daysRemaining(m.maturityDateUnixTs))} days`}{" "}
                      ·{" "}
                      {new Date(
                        m.maturityDateUnixTs * 1000,
                      ).toLocaleDateString()}{" "}
                      {(holdings.get(m.ptMint) || 0n) > 0n
                        ? "· In your wallet"
                        : ""}
                    </option>
                  ))}
                  <option value="custom">Enter an older vault address</option>
                </select>
              </label>
              {custom && (
                <label>
                  Source vault address
                  <input
                    value={source}
                    disabled={busy}
                    onChange={(e) => setSource(e.target.value.trim())}
                    placeholder="Solana vault address"
                  />
                </label>
              )}
              <label>
                Principal amount
                <input
                  inputMode="decimal"
                  value={amount}
                  disabled={busy}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
              </label>
              {sourceMarket && wallet && (
                <p className="footnote">
                  Indexed wallet Principal:{" "}
                  {fromRaw(
                    (holdings.get(sourceMarket.ptMint) || 0n).toString(),
                    sourceMarket.decimals,
                  )}
                  . Spendable balance is checked during simulation.
                </p>
              )}
              <label>
                Destination Principal market
                <select
                  value={target}
                  disabled={busy}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="">Choose the next market</option>
                  {destinations.map((m) => (
                    <option key={m.vaultAddress} value={m.vaultAddress}>
                      {m.tokenName} ·{" "}
                      {Math.ceil(daysRemaining(m.maturityDateUnixTs))} days ·{" "}
                      {pct(m.impliedApy)} implied APY{" "}
                      {sourceMarket &&
                      m.baseTokenMint === sourceMarket.baseTokenMint
                        ? "· Matching asset candidate"
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
              <p className="footnote">
                Matching asset candidates appear first. The engine verifies the
                actual settlement token onchain before opening the flow.
              </p>
              <button
                className="primary full"
                disabled={busy || !source || !target || !amount}
                onClick={prepare}
              >
                {busy ? "Checking settlement route…" : "Prepare rollover"}
                <ArrowRight size={16} />
              </button>
            </Panel>
          ) : (
            <>
              <Panel title={complete ? "Migration complete" : "Migration sequence"}>
                <div className="rollover-route">
                  <strong>
                    {selectedSource?.tokenName ||
                      progress.plan.source.slice(0, 8) + "…"}
                  </strong>
                  <ArrowRight size={20} />
                  <strong>
                    {targetMarket?.tokenName ||
                      progress.plan.target.slice(0, 8) + "…"}
                  </strong>
                </div>
                <dl className="details">
                  <div>
                    <dt>Starting principal</dt>
                    <dd>{progress.plan.amount} Principal</dd>
                  </div>
                  <div>
                    <dt>Settlement asset</dt>
                    <dd>{progress.plan.settlement.symbol}</dd>
                  </div>
                  <div>
                    <dt>Exit method at preparation</dt>
                    <dd>
                      {progress.plan.mode === "redeem"
                        ? "Maturity redemption"
                        : "Market sale"}
                    </dd>
                  </div>
                  {proceeds.data && (
                    <div>
                      <dt>Confirmed proceeds</dt>
                      <dd>
                        {proceeds.data.amount} {proceeds.data.settlement.symbol}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="footnote">
                  Two separate transactions. After the exit, proceeds stay in
                  your wallet until you approve reinvestment. Early exits use
                  market prices. Only the net received amount is used for the
                  next purchase.
                </p>
              </Panel>
              {!wallet ? (
                <Panel>
                  <p>
                    Connect your wallet to simulate and approve this rollover.
                  </p>
                  <WalletButton />
                </Panel>
              ) : (
                <>
                  <div className="rollover-step">
                    <span className={exitConfirmed ? "done" : ""}>
                      {exitConfirmed ? <Check size={16} /> : "1"}
                    </span>
                    <h2>Exit current Principal</h2>
                  </div>
                  {!progress.exit ? (
                    <RolloverAction
                      key="exit"
                      stage="exit"
                      progress={progress}
                      wallet={wallet}
                      onSubmitted={(signature, expiry) =>
                        save({
                          ...progress,
                          exit: signature,
                          exitExpiry: expiry,
                        })
                      }
                      onBusy={setBusy}
                    />
                  ) : (
                    <Panel>
                      <a
                        href={`https://solscan.io/tx/${progress.exit}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View exit transaction ↗
                      </a>
                      <p role="status">
                        {exitStatus.data?.err != null
                          ? "Exit failed or expired without confirmation."
                          : exitConfirmed
                            ? "Exit confirmed."
                            : "Exit submitted. Waiting for confirmation; do not repeat it."}
                      </p>
                      {exitStatus.data?.err != null && (
                        <button onClick={() => save({ ...progress, exit: "" })}>
                          Retry failed exit
                        </button>
                      )}
                      {!exitConfirmed && (
                        <button
                          onClick={() => exitStatus.refetch()}
                          disabled={exitStatus.isFetching}
                        >
                          Check confirmation
                        </button>
                      )}
                    </Panel>
                  )}
                  <div className="rollover-step">
                    <span className={complete ? "done" : ""}>
                      {complete ? <Check size={16} /> : "2"}
                    </span>
                    <h2>Enter next maturity</h2>
                  </div>
                  {progress.enter ? (
                    <Panel>
                      <a
                        href={`https://solscan.io/tx/${progress.enter}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View reinvestment transaction ↗
                      </a>
                      <p role="status">
                        {enterStatus.data?.err != null
                          ? "Purchase failed or expired. Your exit will not be repeated."
                          : complete
                            ? "Confirmed. Your new Principal position is in your wallet."
                            : "Purchase submitted. Waiting for confirmation."}
                      </p>
                      {enterStatus.data?.err != null && (
                        <button
                          onClick={() => save({ ...progress, enter: "" })}
                        >
                          Retry purchase only
                        </button>
                      )}
                      {!complete && (
                        <button
                          onClick={() => enterStatus.refetch()}
                          disabled={enterStatus.isFetching}
                        >
                          Check confirmation
                        </button>
                      )}
                    </Panel>
                  ) : proceeds.data ? (
                    <RolloverAction
                      key="enter"
                      stage="enter"
                      progress={progress}
                      wallet={wallet}
                      onSubmitted={(signature, expiry) =>
                        save({
                          ...progress,
                          enter: signature,
                          enterExpiry: expiry,
                        })
                      }
                      onBusy={setBusy}
                    />
                  ) : (
                    <Panel>
                      <p>
                        {!exitConfirmed
                          ? "Your confirmed exit proceeds unlock this step."
                          : proceeds.isPending
                            ? "Reading confirmed proceeds…"
                            : "Receipt not available yet."}
                      </p>
                      {proceeds.isError && (
                        <>
                          <p role="alert">{friendly(proceeds.error)}</p>
                          <button onClick={() => proceeds.refetch()}>
                            Check proceeds again
                          </button>
                        </>
                      )}
                    </Panel>
                  )}
                </>
              )}
              {((!progress.exit && !progress.enter) || complete) && (
                <button disabled={busy} onClick={reset}>
                  {complete ? "Start another rollover" : "Change rollover"}
                </button>
              )}
            </>
          )}
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          {markets.isError && (
            <State
              title="Route data unavailable"
              detail="Retry to discover current destinations."
              retry={() => markets.refetch()}
            />
          )}
        </div>
        <aside>
          <Panel title="Migration architecture">
            <ol className="rollover-guide">
              <li>
                <Clock3 size={20} />
                <div>
                  <strong>Choose your next maturity</strong>
                  <p>
                    Compare destination APY and remaining term. Both vaults must
                    settle in the same token.
                  </p>
                </div>
              </li>
              <li>
                <Repeat2 size={20} />
                <div>
                  <strong>Release your principal</strong>
                  <p>
                    Redeem matured Principal at the vault rate, or sell active Principal
                    through the market. Each exit is simulated before approval.
                  </p>
                </div>
              </li>
              <li>
                <Check size={20} />
                <div>
                  <strong>Reinvest confirmed proceeds</strong>
                  <p>
                    A fresh simulated purchase uses the amount received from
                    your exit. Existing wallet balances are not added to the
                    rollover budget.
                  </p>
                </div>
              </li>
            </ol>
          </Panel>
          <Panel title="Authorize each operation">
            <p className="muted">
              No scheduled execution or background spending. Each leg requires
              your wallet approval. If reinvestment is unavailable, your
              settlement tokens remain in your wallet.
            </p>
            <Link href="/radar">Compare yields in Radar ↗</Link>
            <br />
            <Link href="/portfolio">Open portfolio ↗</Link>
          </Panel>
        </aside>
      </div>
      <RiskNote />
    </div>
  );
}
function RolloverAction({
  stage,
  progress,
  wallet,
  onSubmitted,
  onBusy,
}: {
  stage: "exit" | "enter";
  progress: Progress;
  wallet: string;
  onSubmitted: (signature: string, expiry: number) => void;
  onBusy: (value: boolean) => void;
}) {
  const { publicKey, signTransaction } = useWallet();
  const [slippage] = useLocal("works-7571-slippage", 50);
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const [now, setNow] = useState(0);
  const lock = useRef(false),
    current = useRef("");
  const context = JSON.stringify([
    wallet,
    publicKey?.toBase58(),
    slippage,
    stage,
    progress,
  ]);
  current.current = context;
  useEffect(
    () => () => {
      current.current = "unmounted";
    },
    [],
  );
  useEffect(() => {
    setOrder(null);
  }, [context]);
  useEffect(() => {
    if (!order) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [order]);
  async function act() {
    if (
      lock.current ||
      !signTransaction ||
      !publicKey ||
      publicKey.toBase58() !== wallet
    )
      return;
    lock.current = true;
    setBusy(true);
    onBusy(true);
    try {
      if (!order || Date.now() >= order.expiresAt) {
        setOrder(null);
        setStatus("Checking balances and simulating…");
        const next = await fetchJson<Order>(
          "/api/rollover/order",
          post({
            ...progress.plan,
            taker: wallet,
            stage,
            signature: progress.exit || undefined,
            slippageBps: slippage,
          }),
        );
        if (current.current !== context) return;
        setOrder(next);
        setNow(Date.now());
        setStatus("Simulation passed. Review the changes before approving.");
        return;
      }
      const tx = VersionedTransaction.deserialize(
        Uint8Array.from(atob(order.transaction), (c) => c.charCodeAt(0)),
      );
      if (!tx.message.staticAccountKeys[0].equals(publicKey))
        throw Error("Wallet changed. Simulate again.");
      setStatus("Awaiting wallet approval…");
      const signed = await signTransaction(tx);
      if (current.current !== context || Date.now() >= order.expiresAt)
        throw Error(
          "Wallet, inputs or quote changed. Nothing submitted. Simulate again.",
        );
      if (!signed.signatures[0]?.some((n) => n !== 0))
        throw Error("Wallet signature missing.");
      const signature = rolloverSignature(signed.signatures[0]);
      onSubmitted(signature, order.lastValidBlockHeight);
      // A known signature is retained even if the relay response is lost.
      await fetchJson(
        "/api/swap/execute",
        post({
          authorization: order.authorization,
          signedTransaction: btoa(String.fromCharCode(...signed.serialize())),
        }),
      );
    } catch (e) {
      if (current.current === context) {
        setOrder(null);
        setStatus(friendly(e));
      }
    } finally {
      lock.current = false;
      if (current.current === context) setBusy(false);
      onBusy(false);
    }
  }
  return (
    <Panel
      title={
        stage === "exit" ? "Review exit transaction" : "Review reinvestment"
      }
    >
      {order && (
        <>
          <span className="badge">SIMULATION PASSED</span>
          <dl className="details">
            {order.changes.map((change, i) => (
              <div key={i}>
                <dt>{tokenLabel(change.symbol)}</dt>
                <dd>
                  {change.amount.startsWith("-") ? "−" : "+"}
                  {fromRaw(change.amount.replace(/^-/, ""), change.decimals)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="footnote">{order.note}</p>
          <p className="footnote">
            {now >= order.expiresAt
              ? "Quote expired. Simulate again."
              : `Quote expires in ${Math.max(0, Math.ceil((order.expiresAt - now) / 1000))} seconds.`}
          </p>
        </>
      )}
      <p className="footnote">
        Slippage: {slippage / 100}%. SOL is required for network fees and
        account rent. Maturity redemption follows the vault exchange rate.
      </p>
      <button
        className="primary full"
        disabled={busy || !signTransaction}
        onClick={act}
      >
        {busy
          ? "Preparing…"
          : order && now < order.expiresAt
            ? "Approve in wallet"
            : "Simulate transaction"}
      </button>
      <p role="status" className="transaction-status">
        {status}
      </p>
    </Panel>
  );
}

