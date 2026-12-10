"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { Layers3, CalendarDays, ArrowUpRight } from "lucide-react";
import { useMarkets, fetchJson } from "@/hooks/data";
import { TOKENS } from "@/lib/solana";
import { daysRemaining, fromRaw, pct } from "@/lib/analytics";
import { incomeLadder, spreadMaturities } from "@/lib/income-ladder";
import type { ZapPlan } from "@/lib/zap";
import { Panel, State, RiskNote } from "./ui";
import { TokenIcon } from "./token-icon";

type Draft = {
  budget: string;
  mint: string;
  selected: string[];
  mode: "equal" | "custom";
  weights: Record<string, string>;
};
const initial: Draft = {
  budget: "1000",
  mint: TOKENS[1].mint,
  selected: [],
  mode: "equal",
  weights: {},
};
const key = "works-7571-income-ladder-v1";
export function IncomeLadder() {
  const q = useMarkets();
  const [draft, setDraft] = useState<Draft>(initial);
  const [loaded, setLoaded] = useState(false);
  const [checks, setChecks] = useState<
    Record<string, { plan?: ZapPlan; error?: string; busy?: boolean }>
  >({});
  const [busy, setBusy] = useState(false);
  const lock = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || "null");
      if (
        saved &&
        typeof saved.budget === "string" &&
        TOKENS.some((t) => t.mint === saved.mint) &&
        Array.isArray(saved.selected) &&
        saved.selected.length <= 6 &&
        saved.selected.every((v: unknown) => typeof v === "string") &&
        ["equal", "custom"].includes(saved.mode) &&
        saved.weights &&
        Object.values(saved.weights).every((v) => typeof v === "string")
      )
        setDraft(saved);
    } catch {}
    setLoaded(true);
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (loaded)
      try {
        sessionStorage.setItem(key, JSON.stringify(draft));
      } catch {}
  }, [draft, loaded]);
  function change(patch: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...patch }));
    setChecks({});
  }
  const token = TOKENS.find((t) => t.mint === draft.mint)!;
  const markets = (q.data?.markets || [])
    .filter(
      (m) =>
        m.marketStatus === "active" &&
        m.tickSpace != null &&
        daysRemaining(m.maturityDateUnixTs) > 0,
    )
    .sort((a, b) => a.maturityDateUnixTs - b.maturityDateUnixTs);
  const selected = draft.selected.flatMap((id) => {
    const m = markets.find((m) => m.vaultAddress === id);
    return m ? [m] : [];
  });
  let rows: ReturnType<typeof incomeLadder> = [],
    error = "";
  try {
    if (selected.length !== draft.selected.length)
      throw Error(
        "A selected market has matured or is unavailable. Update your selection.",
      );
    rows = incomeLadder(
      selected,
      draft.budget,
      token.decimals,
      draft.mode === "custom"
        ? selected.map((m) => Number(draft.weights[m.vaultAddress] ?? "1"))
        : undefined,
    );
  } catch (e) {
    error = e instanceof Error ? e.message : "Review your parameters.";
  }
  async function quoteAll() {
    if (lock.current || !rows.length) return;
    lock.current = true;
    setBusy(true);
    setChecks({});
    try {
      for (let i = 0; i < rows.length; i += 2)
        await Promise.all(
          rows.slice(i, i + 2).map(async (row) => {
            const id = row.market.vaultAddress;
            if (!alive.current) return;
            setChecks((c) => ({ ...c, [id]: { busy: true } }));
            try {
              const plan = await fetchJson<ZapPlan>("/api/zap/quote", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  vault: id,
                  kind: "PT",
                  amount: row.amount,
                  inputMint: token.mint,
                  slippageBps: 50,
                }),
              });
              if (alive.current) setChecks((c) => ({ ...c, [id]: { plan } }));
            } catch (e) {
              const message =
                e instanceof Error ? e.message : "Quote unavailable.";
              const detail = /ExchangeRateChangeTooLarge/i.test(message)
                ? "Vault exchange-rate safeguard blocked this quote."
                : message.length > 240
                  ? "This route is unavailable for the selected size. Try another market or allocation."
                  : message;
              if (alive.current)
                setChecks((c) => ({ ...c, [id]: { error: detail } }));
            }
          }),
        );
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <div className="income-page">
      <header className="income-hero">
        <span className="radar-eyebrow">
          <Layers3 size={17} /> ALLOCATION MATRIX
        </span>
        <h1>
          One capital plan.
          <br />
          <span>Composable allocations.</span>
        </h1>
        <p>
          Sequence Principal allocations across maturities. Set a SOL or USDC budget and authorize each quoted position separately.
        </p>
      </header>
      <div className="income-layout">
        <section>
          <Panel title="Compose a settlement sequence">
            <div className="two-col">
              <label>
                Total funding budget
                <input
                  inputMode="decimal"
                  value={draft.budget}
                  disabled={busy || !loaded}
                  onChange={(e) => change({ budget: e.target.value })}
                />
              </label>
              <label>
                Funding token
                <select
                  value={draft.mint}
                  disabled={busy || !loaded}
                  onChange={(e) => change({ mint: e.target.value })}
                >
                  {TOKENS.map((t) => (
                    <option key={t.mint} value={t.mint}>
                      {t.symbol}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Allocation style
              <select
                value={draft.mode}
                disabled={busy || !loaded}
                onChange={(e) =>
                  change({ mode: e.target.value as Draft["mode"] })
                }
              >
                <option value="equal">Equal allocations</option>
                <option value="custom">Custom relative weights</option>
              </select>
            </label>
            <div className="income-presets">
              {[3, 4, 6].map((n) => (
                <button
                  key={n}
                  disabled={busy || !loaded || markets.length < 2}
                  onClick={() =>
                    change({
                      selected: spreadMaturities(markets, n).map(
                        (m) => m.vaultAddress,
                      ),
                    })
                  }
                >
                  {n} maturity dates
                </button>
              ))}
              <button
                disabled={busy || !loaded}
                onClick={() => change({ selected: [] })}
              >
                Clear
              </button>
            </div>
            <p className="footnote">
              Presets spread selections across available dates, choosing
              alphabetically within each date. Edit any market below. Custom
              weights are relative: 2 gives twice the allocation of 1.
            </p>
            {q.isPending ? (
              <State title="Loading maturity dates…" />
            ) : q.isError ? (
              <State title="Market routes unavailable" retry={() => q.refetch()} />
            ) : (
              <div className="income-market-list">
                {markets.map((m) => {
                  const checked = draft.selected.includes(m.vaultAddress);
                  return (
                    <div className="income-market" key={m.vaultAddress}>
                      <label>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={
                            busy ||
                            !loaded ||
                            (!checked && draft.selected.length >= 6)
                          }
                          onChange={() =>
                            change({
                              selected: checked
                                ? draft.selected.filter(
                                    (id) => id !== m.vaultAddress,
                                  )
                                : [...draft.selected, m.vaultAddress],
                            })
                          }
                        />
                        <TokenIcon
                          mint={m.underlyingAsset.mint}
                          name={m.tokenName}
                        />
                        <span>
                          <strong>{m.tokenName}</strong>
                          <small>
                            {new Date(
                              m.maturityDateUnixTs * 1000,
                            ).toLocaleDateString("en-GB", {
                              timeZone: "UTC",
                            })}{" "}
                            · {pct(m.impliedApy)} implied APY in{" "}
                            {m.quoteAsset.ticker}
                          </small>
                        </span>
                      </label>
                      {checked && draft.mode === "custom" && (
                        <input
                          aria-label={`Allocation weight for ${m.tokenName}`}
                          className="income-weight"
                          type="number"
                          min="1"
                          max="10000"
                          step="1"
                          value={draft.weights[m.vaultAddress] ?? "1"}
                          disabled={busy}
                          onChange={(e) =>
                            change({
                              weights: {
                                ...draft.weights,
                                [m.vaultAddress]: e.target.value,
                              },
                            })
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {draft.selected.some(
              (id) => !markets.some((m) => m.vaultAddress === id),
            ) &&
              !q.isPending && (
                <button
                  disabled={busy}
                  onClick={() =>
                    change({
                      selected: draft.selected.filter((id) =>
                        markets.some((m) => m.vaultAddress === id),
                      ),
                    })
                  }
                >
                  Remove unavailable markets
                </button>
              )}
          </Panel>
        </section>
        <section>
          <Panel
            title="Settlement timeline"
            action={<CalendarDays size={18} />}
          >
            {error ? (
              <State
                title={error}
                detail="Choose two to six markets across at least two maturity dates."
              />
            ) : (
              <>
                <div className="income-total">
                  <span>Total allocation</span>
                  <strong>
                    {draft.budget} {token.symbol}
                  </strong>
                  <small>
                    {rows.length} rungs ·{" "}
                    {
                      new Set(
                        rows.map((r) =>
                          Math.floor(r.market.maturityDateUnixTs / 86400),
                        ),
                      ).size
                    }{" "}
                    maturity dates
                  </small>
                </div>
                <div
                  className="income-allocation-bar"
                  aria-label="Budget allocation"
                >
                  {rows.map((row, i) => (
                    <span
                      key={row.market.vaultAddress}
                      style={{ flex: row.share, opacity: 1 - i * 0.1 }}
                      title={`${row.market.tokenName}: ${row.amount} ${token.symbol}`}
                    />
                  ))}
                </div>
                <ol className="income-schedule">
                  {rows.map((row, i) => {
                    const result = checks[row.market.vaultAddress],
                      plan = result?.plan;
                    return (
                      <li key={row.market.vaultAddress}>
                        <div className="income-rung-number">{i + 1}</div>
                        <div className="income-rung-body">
                          <div className="income-rung-top">
                            <strong>{row.market.tokenName}</strong>
                            <b>
                              {row.amount} {token.symbol}
                            </b>
                          </div>
                          <p>
                            {new Date(
                              row.market.maturityDateUnixTs * 1000,
                            ).toLocaleDateString("en-GB", {
                              timeZone: "UTC",
                            })}{" "}
                            ·{" "}
                            {Math.ceil(
                              daysRemaining(row.market.maturityDateUnixTs),
                            )}{" "}
                            days · {(row.share * 100).toFixed(1)}% of budget
                          </p>
                          <div className="income-quote" aria-live="polite">
                            {result?.busy ? (
                              "Checking funding and Principal route…"
                            ) : result?.error ? (
                              <>
                                <strong>Quote unavailable</strong>
                                <p>{result.error}</p>
                              </>
                            ) : plan ? (
                              <>
                                <strong>
                                  {fromRaw(
                                    plan.expectedOutput,
                                    plan.outputDecimals,
                                  )}{" "}
                                  Principal estimated
                                </strong>
                                <p>
                                  Minimum:{" "}
                                  {fromRaw(
                                    plan.minimumOutput,
                                    plan.outputDecimals,
                                  )}{" "}
                                  Principal ·{" "}
                                  {new Date(
                                    plan.fetchedAt,
                                  ).toLocaleTimeString()}
                                </p>
                              </>
                            ) : (
                              "Quote this rung to preview Principal output."
                            )}
                          </div>
                          <Link
                            className="button"
                            href={`/zap?${new URLSearchParams({ market: row.market.vaultAddress, amount: row.amount, funding: token.mint, from: "ladder" })}`}
                          >
                            Open rung in Zap <ArrowUpRight size={14} />
                          </Link>
                          <Link
                            className="income-roll-link"
                            href={`/rollover?market=${row.market.vaultAddress}`}
                          >
                            Plan rollover ↗
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <button
                  className="primary full"
                  disabled={busy}
                  onClick={quoteAll}
                >
                  {busy ? "Checking ladder routes…" : "Quote all rungs"}
                </button>
              </>
            )}
            <p className="footnote">
              This is a funding plan, not a record of purchased positions. Each
              rung opens in Zap for a fresh quote and separate wallet approvals.
              Your draft stays in this browser tab.
            </p>
          </Panel>
          <Panel title="Map each settlement window">
            <p className="muted">
              Principal is redeemable at maturity under its vault’s terms. The dates
              above are redemption windows, not monthly coupon payments.
              Displayed allocations are funding amounts, not projected payouts.
            </p>
            <p className="footnote">
              Quote checks use 0.5% slippage per leg. Funding swaps and Principal
              purchases are separate transactions. Different underlying assets
              have different risks; their APYs are not combined into a portfolio
              return. Keep additional SOL for fees and account rent.
            </p>
            <Link href="/portfolio">
              Track purchased positions in Portfolio ↗
            </Link>
          </Panel>
        </section>
      </div>
      <RiskNote />
    </div>
  );
}

