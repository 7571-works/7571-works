"use client";
import { TokenIcon } from "./token-icon";
import { useMarkets } from "@/hooks/data";
import { Title, Panel, State } from "./ui";
import dynamic from "next/dynamic";
const YieldCurve = dynamic(() => import("./charts").then((m) => m.YieldCurve), {
  ssr: false,
  loading: () => <State title="Building market view…" />,
});
import { Calculator } from "./calculator";
import { MarketTable } from "./markets";
import { pct, daysRemaining } from "@/lib/analytics";
export function Analytics({ rates = false }: { rates?: boolean }) {
  const q = useMarkets();
  const markets = q.data?.markets || [];
  return (
    <>
      <Title
        title={rates ? "Rate Observatory" : "Market Intelligence"}
        description={
          rates
            ? "Compare market-implied rates with the underlying yield source."
            : "Evaluate strategy assumptions alongside observed market conditions."
        }
      />
      <div className="two-col">
        <Panel title="Maturity & implied yield">
          <YieldCurve markets={markets} />
        </Panel>
        <Panel title="Fixed vs variable spread">
          <div className="spread-list">
            {markets
              .filter(
                (m) =>
                  m.impliedApy != null &&
                  m.underlyingApy != null &&
                  daysRemaining(m.maturityDateUnixTs) > 0,
              )
              .sort(
                (a, b) =>
                  b.impliedApy! -
                  b.underlyingApy! -
                  (a.impliedApy! - a.underlyingApy!),
              )
              .slice(0, 6)
              .map((m) => (
                <div key={m.vaultAddress}>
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
                        .slice(0, 10)}
                    </small>
                  </span>
                  <strong>
                    {pct(m.impliedApy! - m.underlyingApy!)}
                    <small>percentage points</small>
                  </strong>
                </div>
              ))}
          </div>
          <p className="footnote">
            Implied APY minus observed underlying APY. A spread is not a
            risk-free arbitrage or forecast.
          </p>
        </Panel>
      </div>
      <Calculator />
      {rates && (
        <Panel title="Rate observations">
          {q.isError ? (
            <State title="Rates unavailable" retry={() => q.refetch()} />
          ) : (
            <MarketTable markets={markets} />
          )}
        </Panel>
      )}
    </>
  );
}

