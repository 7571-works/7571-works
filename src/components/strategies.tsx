"use client";
import { TokenIcon } from "./token-icon";
import Link from "next/link";
import { useState } from "react";
import { Title, Panel } from "./ui";
import { Calculator } from "./calculator";
import { useMarkets } from "@/hooks/data";
import { daysRemaining, pct } from "@/lib/analytics";
import { planLadder } from "@/lib/strategy-plan";
import { SwapPanel } from "./swap";
const strategies = [
  [
    "Allocation Matrix",
    "Allocate SOL or USDC across staggered Principal maturities, quote each rung and open it in Zap.",
    "Build",
    "/income-ladder",
  ],
  [
    "Fixed yield",
    "Buy Principal and hold to maturity. Redemption remains exposed to the underlying protocol.",
    "Market risk",
    "/markets",
  ],
  [
    "Long yield",
    "Buy Yield Rights when future yield may exceed the rate implied by its purchase price.",
    "High risk",
    "/trade",
  ],
  [
    "Liquidity provision",
    "Earn fees with concentrated rate exposure. Monitor range and inventory changes.",
    "High risk",
    "/earn",
  ],
  [
    "Yield rotation",
    "Compare variable yield with fixed rates before changing exposure. Switching incurs fees.",
    "Analysis",
    "/rates",
  ],
  [
    "Rewards",
    "Review your LP fees and reward balances, then simulate a claim before signing.",
    "Claim",
    "/portfolio",
  ],
];
export function Strategies() {
  const q = useMarkets();
  const [capital, setCapital] = useState("1000");
  const [selected, setSelected] = useState<string[]>([]);
  const [plan, setPlan] = useState<ReturnType<typeof planLadder>>([]);
  const [planError, setPlanError] = useState("");
  const [step, setStep] = useState(0);
  const [receipts, setReceipts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Title
        title="Strategy Library"
        description="Build a sequence of market operations. Model the result, then review every authorization."
      />
      <div className="strategy-grid">
        {strategies.map(([title, body, risk, url]) => (
          <Panel
            key={title}
            title={title}
            action={<span className="badge">{risk}</span>}
          >
            <p>{body}</p>

            <Link className="external" href={url}>
              Explore {title.toLowerCase()}
            </Link>
          </Panel>
        ))}
      </div>
      <Panel
        title="Sequential allocation builder"
        action={<span className="badge">Plan & review</span>}
      >
        <p>
          Select markets to allocate an equal share of your underlying-token
          budget. Executable plans require matching underlying assets;
          mixed-asset selections are rejected before trading.
        </p>
        <label>
          Budget in selected underlying token
          <input
            type="number"
            min="0"
            value={capital}
            onChange={(e) => setCapital(e.target.value)}
          />
        </label>
        <div className="ladder">
          {q.data?.markets
            .filter((m) => daysRemaining(m.maturityDateUnixTs) > 0)
            .sort((a, b) => a.maturityDateUnixTs - b.maturityDateUnixTs)
            .map((m) => (
              <label key={m.vaultAddress}>
                <input
                  type="checkbox"
                  checked={selected.includes(m.vaultAddress)}
                  onChange={() =>
                    setSelected(
                      selected.includes(m.vaultAddress)
                        ? selected.filter((x) => x !== m.vaultAddress)
                        : [...selected, m.vaultAddress],
                    )
                  }
                />
                <span>
                  <TokenIcon
                    mint={m.underlyingAsset.mint}
                    name={m.tokenName}
                    className="inline-token"
                  />{" "}
                  {m.tokenName}
                  <small>
                    {new Date(m.maturityDateUnixTs * 1000)
                      .toISOString()
                      .slice(0, 10)}{" "}
                    · {pct(m.impliedApy)}
                  </small>
                </span>
                <b>
                  {selected.includes(m.vaultAddress)
                    ? `${(100 / selected.length).toFixed(1)}% · ${Math.max(0, +capital / selected.length).toFixed(2)}`
                    : "—"}
                </b>
              </label>
            ))}
        </div>
        <p className="footnote">
          To execute, select up to eight active CLMM markets with the same
          underlying token. The budget is in that token, excludes network fees,
          and is divided in exact base units. Each leg needs its own fresh quote
          and wallet approval. This is sequential, not atomic: completed trades
          remain if a later leg fails. No automatic rebalancing or borrowing.
        </p>
        <button
          disabled={busy || !selected.length}
          onClick={() => {
            try {
              setPlan(
                planLadder(
                  (q.data?.markets || []).filter((m) =>
                    selected.includes(m.vaultAddress),
                  ),
                  capital,
                ),
              );
              setStep(0);
              setReceipts({});
              setPlanError("");
            } catch (error) {
              setPlanError(
                error instanceof Error ? error.message : "Invalid plan",
              );
            }
          }}
        >
          Review selected trades
        </button>
        {planError && (
          <p role="alert" className="notice">
            {planError}
          </p>
        )}
      </Panel>
      {plan.length > 0 && (
        <Panel title={`Ladder execution · ${step + 1} of ${plan.length}`}>
          <p>
            {plan[step].market.tokenName} · {plan[step].amount}{" "}
            {plan[step].market.underlyingAsset.ticker} planned input
          </p>
          {receipts[step] ? (
            <p role="status">Confirmed: {receipts[step]}</p>
          ) : (
            <SwapPanel
              key={plan[step].market.vaultAddress + plan[step].amount}
              initialAmount={plan[step].amount}
              yieldTrade={{
                market: plan[step].market,
                kind: "PT",
                side: "Buy",
              }}
              onBusy={setBusy}
              onConfirmed={(signature) => {
                setBusy(false);
                setReceipts((previous) => ({ ...previous, [step]: signature }));
              }}
            />
          )}
          <button
            disabled={busy || step === 0}
            onClick={() => setStep(step - 1)}
          >
            Previous leg
          </button>{" "}
          <button
            disabled={busy || !receipts[step] || step === plan.length - 1}
            onClick={() => setStep(step + 1)}
          >
            Next leg
          </button>
          {receipts[step] && step === plan.length - 1 && (
            <p>
              All reviewed legs have confirmed. Refresh your portfolio to see
              the positions.
            </p>
          )}
        </Panel>
      )}
      <Calculator />
    </>
  );
}

