"use client";
import Link from "next/link";
import { useState } from "react";
import { FlaskConical, ArrowUpRight, RotateCcw } from "lucide-react";
import { useMarkets } from "@/hooks/data";
import { daysRemaining, num, pct } from "@/lib/analytics";
import { modelYieldLab, decayPrice, type LabInputs } from "@/lib/yield-lab";
import type { Market } from "@/types/market";
import { Panel, State } from "./ui";
export function YieldLab({ initialVault }: { initialVault?: string }) {
  const q = useMarkets();
  const [vault, setVault] = useState(initialVault || "custom");
  const markets = (q.data?.markets || []).filter(
    (m) =>
      daysRemaining(m.maturityDateUnixTs) > 0 && (m.ytPriceInAsset || 0) > 0,
  );
  const market = markets.find((m) => m.vaultAddress === vault);
  return (
    <div className="lab-page">
      <section className="lab-hero">
        <span className="zap-eyebrow">
          <FlaskConical size={17} /> 7571 Works STRATEGY LAB
        </span>
        <h1>
          Compose the scenario.
          <br />
          <span>Understand the outcome.</span>
        </h1>
        <p>
          Model a market strategy before execution: entry price, future rates and time to expiry.
        </p>
      </section>
      <div className="lab-source">
        <label>
          Scenario source
          <select value={vault} onChange={(e) => setVault(e.target.value)}>
            <option value="custom">Custom scenario · example inputs</option>
            {markets.map((m) => (
              <option key={m.vaultAddress} value={m.vaultAddress}>
                {m.tokenName} ·{" "}
                {new Date(m.maturityDateUnixTs * 1000).toLocaleDateString(
                  "en-GB",
                  { timeZone: "UTC" },
                )}
              </option>
            ))}
          </select>
        </label>
        <span className="badge">
          {market ? "Market-seeded assumptions" : "SIMULATOR"}
        </span>
      </div>
      {q.isError && (
        <State
          title="Live market data unavailable"
          detail="The custom simulator still works. Retry to load market snapshots."
          retry={() => q.refetch()}
        />
      )}
      {vault !== "custom" && !market ? (
        <State
          title={
            q.isPending
              ? "Loading selected market…"
              : "Selected market unavailable or matured"
          }
          detail="Choose another market or use a custom scenario."
        />
      ) : (
        <LabWorkspace
          key={vault}
          market={market}
          fetchedAt={q.data?.fetchedAt}
        />
      )}
    </div>
  );
}
function LabWorkspace({
  market,
  fetchedAt,
}: {
  market?: Market;
  fetchedAt?: string;
}) {
  const initial = () => ({
    investment: "1000",
    entryPrice: String(market?.ytPriceInAsset || 0.02),
    notional: "1",
    futureApy: String(Math.max(0, (market?.underlyingApy ?? 0.08) * 100)),
    maturityDays: String(
      market
        ? Math.max(1, Math.floor(daysRemaining(market.maturityDateUnixTs)))
        : 90,
    ),
    tradingFeeBps: "0",
    yieldFeeBps: "0",
  });
  const [fields, setFields] = useState(initial);
  const [holding, setHolding] = useState(Number(initial().maturityDays));
  const [exitMode, setExitMode] = useState<"decay" | "custom">("decay");
  const [exitPrice, setExitPrice] = useState("0");
  const [snapshotTime] = useState(fetchedAt);
  const unit = market?.quoteAsset.ticker || "quote units";
  const maturity = Number(fields.maturityDays);
  const days = Math.min(holding, Math.max(0, maturity));
  const expiry = days >= maturity;
  const assumedExit = expiry
    ? 0
    : exitMode === "decay"
      ? decayPrice(Number(fields.entryPrice), days, maturity)
      : Number(exitPrice);
  const input: LabInputs = {
    investment: Number(fields.investment),
    entryPrice: Number(fields.entryPrice),
    notional: Number(fields.notional),
    futureApy: Number(fields.futureApy) / 100,
    maturityDays: maturity,
    holdingDays: days,
    exitPrice: assumedExit,
    tradingFeeBps: Number(fields.tradingFeeBps),
    yieldFeeBps: Number(fields.yieldFeeBps),
  };
  const valid =
    Object.values(fields).every((s) => s.trim() !== "") &&
    (exitMode !== "custom" || expiry || exitPrice.trim() !== "");
  const result = valid ? modelYieldLab(input) : null;
  const scenarios = [0, 0.5, 1, 1.5, 2]
    .map((mult) => ({
      apy: Math.min(10, input.futureApy * mult),
      label:
        mult === 0
          ? "Zero yield"
          : mult === 0.5
            ? "Half yield"
            : mult === 1
              ? "Your scenario"
              : mult === 1.5
                ? "Higher yield"
                : "Double yield",
    }))
    .map((s) => ({
      ...s,
      result: valid ? modelYieldLab({ ...input, futureApy: s.apy }) : null,
    }));
  function field(
    key: keyof typeof fields,
    label: string,
    min: string,
    max?: string,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          step="any"
          min={min}
          max={max}
          value={fields[key]}
          onChange={(e) =>
            setFields((prev) => ({ ...prev, [key]: e.target.value }))
          }
        />
      </label>
    );
  }
  function reset() {
    const next = initial();
    setFields(next);
    setHolding(Number(next.maturityDays));
    setExitMode("decay");
    setExitPrice("0");
  }
  return (
    <>
      <div className="lab-layout">
        <Panel
          title="Configure a simulation"
          action={
            <button aria-label="Reset scenario" onClick={reset}>
              <RotateCcw size={15} />
            </button>
          }
        >
          <div className="two-col">
            {field(
              "investment",
              `Budget (${unit}, including entry fee)`,
              "0.000001",
            )}
            {field("entryPrice", `Entry price / Yield Rights (${unit})`, "0.000000001")}
            {field("futureApy", "Assumed future APY (%)", "0", "1000")}
            {field("maturityDays", "Days until maturity", "1", "3650")}
          </div>
          <label className="lab-slider">
            Holding period{" "}
            <strong>
              {num(days, 1)} / {num(maturity, 1)} days
            </strong>
            <input
              aria-label="Holding period in days"
              type="range"
              min="0"
              max={Number.isFinite(maturity) && maturity > 0 ? maturity : 1}
              step="1"
              value={Number.isFinite(days) ? days : 0}
              onChange={(e) => setHolding(Number(e.target.value))}
            />
          </label>
          <div className="lab-presets">
            {[0.25, 0.5, 1].map((f) => (
              <button
                key={f}
                onClick={() => setHolding(Math.max(0, maturity * f))}
              >
                {f === 1
                  ? "Hold to expiry"
                  : f === 0.5
                    ? "Half term"
                    : "Quarter term"}
              </button>
            ))}
          </div>
          {!expiry && (
            <>
              <label>
                Early-exit price assumption
                <select
                  value={exitMode}
                  onChange={(e) =>
                    setExitMode(e.target.value as "decay" | "custom")
                  }
                >
                  <option value="decay">Linear decay from entry price</option>
                  <option value="custom">Set my own sale price</option>
                </select>
              </label>
              {exitMode === "custom" && (
                <label>
                  Exit price / Yield Rights ({unit})
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={exitPrice}
                    onChange={(e) => setExitPrice(e.target.value)}
                  />
                </label>
              )}
              <p className="footnote">
                Linear decay is a simple scenario assumption, not an executable
                price or protocol valuation.
              </p>
            </>
          )}
          <details className="lab-advanced">
            <summary>Fees and yield notional</summary>
            {field(
              "notional",
              `Yield-bearing notional / Yield Rights (${unit})`,
              "0.000001",
            )}
            <p className="footnote">
              Assumed at 1 quote unit per Yield Rights. Adjust for the vault’s yield
              accounting; this value is not inferred from its token price.
            </p>
            <div className="two-col">
              {field("tradingFeeBps", "Trading fee per leg (bps)", "0", "9999")}
              {field("yieldFeeBps", "Fee on accrued yield (bps)", "0", "9999")}
            </div>
          </details>
          {market && (
            <p className="footnote">
              Entry price and initial APY seeded from Exponent
              {snapshotTime
                ? ` at ${new Date(snapshotTime).toLocaleString()}`
                : ""}
              . Inputs remain editable and do not change when the feed
              refreshes.
            </p>
          )}
        </Panel>
        <div>
          <Panel
            title="Simulated settlement"
            action={
              <span className="badge">
                {expiry ? "AT EXPIRY" : "EARLY EXIT"}
              </span>
            }
          >
            {result ? (
              <>
                <div
                  className={
                    "lab-outcome " + (result.pnl >= 0 ? "positive" : "negative")
                  }
                >
                  <span>Net profit / loss</span>
                  <strong>
                    {result.pnl >= 0 ? "+" : ""}
                    {num(result.pnl)} <small>{unit}</small>
                  </strong>
                  <b>{pct(result.roi)} return on budget</b>
                </div>
                <div className="lab-metrics">
                  <div>
                    <span>Accrued yield, after fee</span>
                    <strong>{num(result.income)}</strong>
                  </div>
                  <div>
                    <span>Yield Rights sale proceeds, after fee</span>
                    <strong>{num(result.sale)}</strong>
                  </div>
                  <div>
                    <span>Breakeven future APY</span>
                    <strong>
                      {result.breakeven == null
                        ? "Not attainable at day 0"
                        : result.breakeven > 100
                          ? ">10,000%"
                          : pct(result.breakeven)}
                    </strong>
                  </div>
                  <div>
                    <span>Yield Rights quantity</span>
                    <strong>{num(result.quantity, 4)}</strong>
                  </div>
                </div>
                <dl className="details">
                  <div>
                    <dt>Total proceeds</dt>
                    <dd>
                      {num(result.proceeds)} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Entry + exit trading fees</dt>
                    <dd>
                      {num(result.entryFee + result.exitFee)} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Assumed exit price / Yield Rights</dt>
                    <dd>
                      {num(assumedExit, 6)} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Maximum modeled loss</dt>
                    <dd>
                      {num(input.investment)} {unit} (100%)
                    </dd>
                  </div>
                </dl>
                <p className="footnote">
                  {expiry
                    ? "Yield Rights have zero residual value at maturity. Only modeled accrued yield contributes to proceeds."
                    : "Breakeven holds your selected exit price fixed and solves for the future APY needed to recover your budget."}
                </p>
              </>
            ) : (
              <State
                title="Review your parameters"
                detail="Enter positive budget, price and notional; APY 0–1,000%; maturity 1–3,650 days; fees below 10,000 bps."
              />
            )}
          </Panel>
          <Panel title="Rate sensitivity">
            <PayoffChart input={input} valid={!!result} />
            <p className="footnote">
              Varying future APY with holding period, fees and assumed exit
              price held constant.
            </p>
          </Panel>
        </div>
      </div>
      <Panel
        title="Compare execution scenarios"
        action={<span className="badge">SAME BUDGET · DIFFERENT YIELD</span>}
      >
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Future APY</th>
                <th>Accrued yield</th>
                <th>Sale proceeds</th>
                <th>Net P/L</th>
                <th>Return</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((s, i) => (
                <tr key={i} className={i === 2 ? "selected" : ""}>
                  <td>{s.label}</td>
                  <td>{Number.isFinite(s.apy) ? pct(s.apy) : "—"}</td>
                  <td>{num(s.result?.income)}</td>
                  <td>{num(s.result?.sale)}</td>
                  <td
                    className={
                      (s.result?.pnl || 0) >= 0 ? "positive" : "negative"
                    }
                  >
                    {num(s.result?.pnl)}
                  </td>
                  <td>{pct(s.result?.roi)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="footnote">
          All amounts in {unit}. Zero-yield expiry produces a full loss of the
          budget. No principal is returned by Yield Rights.
        </p>
      </Panel>
      <div className="lab-bottom">
        <div>
          <h3>Take the next step with a live quote.</h3>
          <p>Use a fresh quote before committing funds.</p>
        </div>
        <Link
          className="primary button"
          href={market ? `/trade/${market.vaultAddress}?kind=YT` : "/zap"}
        >
          {market ? "Open Yield Rights trade" : "Open Capital Composer"}
          <ArrowUpRight size={17} />
        </Link>
      </div>
      <details className="lab-method">
        <summary>Model assumptions and calculation method</summary>
        <p>
          This is a scenario model, not a forecast. Quantity = budget ÷ [entry
          price × (1 + trading fee)]. Yield = quantity × assumed yield-bearing
          notional × [(1 + future APY)^(holding days/365) − 1] × (1 − yield
          fee). Early-sale proceeds = quantity × assumed exit price × (1 −
          trading fee); sale proceeds are always zero at maturity. Net P/L =
          yield + sale proceeds − budget.
        </p>
        <p>
          Assumes a constant nonnegative future rate and ACT/365 effective
          compounding. Excludes rewards, points, network fees, slippage, changes
          in asset price or vault exchange rate, principal impairment and
          liquidity constraints. Fees default to zero and must be adjusted for
          your scenario. Protocol accounting and realized receipts can differ.
        </p>
      </details>
    </>
  );
}
function PayoffChart({ input, valid }: { input: LabInputs; valid: boolean }) {
  if (!valid) return <State title="Enter valid inputs to plot outcomes" />;
  const maxApy = Math.min(10, Math.max(0.2, input.futureApy * 2));
  const points = Array.from({ length: 41 }, (_, i) => {
    const apy = (i / 40) * maxApy;
    return { apy, pnl: modelYieldLab({ ...input, futureApy: apy })!.pnl };
  });
  const low = Math.min(0, ...points.map((p) => p.pnl));
  const high = Math.max(1, ...points.map((p) => p.pnl));
  const y = (v: number) => 160 - ((v - low) / (high - low)) * 135;
  const path = points
    .map((p, i) => `${i ? "L" : "M"}${45 + (i / 40) * 375},${y(p.pnl)}`)
    .join(" ");
  return (
    <svg
      className="lab-chart"
      viewBox="0 0 460 205"
      role="img"
      aria-label={`Projected net profit or loss as future APY ranges from zero to ${pct(maxApy)}. Scenario values are in the table below.`}
    >
      <title>Yield Rights payoff sensitivity</title>
      <line
        x1="45"
        x2="420"
        y1={y(0)}
        y2={y(0)}
        stroke="currentColor"
        opacity=".25"
        strokeDasharray="4 4"
      />
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth="3" />
      <text x="42" y="15">
        {num(high, 0)}
      </text>
      <text x="4" y={y(0) + 4}>
        0
      </text>
      <text x="42" y="178">
        {num(low, 0)}
      </text>
      <text x="45" y="200">
        0% APY
      </text>
      <text x="420" y="200" textAnchor="end">
        {pct(maxApy)} APY
      </text>
    </svg>
  );
}

