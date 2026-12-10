"use client";
import Link from "next/link";
import { Star, ArrowUpRight } from "lucide-react";
import { useLocal } from "@/hooks/data";
import { pct, num, daysRemaining } from "@/lib/analytics";
import type { Market } from "@/types/market";

import { TokenIcon } from "./token-icon";
export { TokenIcon } from "./token-icon";
export function Maturity({ market }: { market: Market }) {
  const days = daysRemaining(market.maturityDateUnixTs);
  return (
    <>
      <span>
        {new Date(market.maturityDateUnixTs * 1000).toLocaleDateString(
          "en-GB",
          { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" },
        )}
      </span>
      <small>
        {days > 0 ? `${Math.ceil(days)} days remaining` : "Matured"} · UTC
      </small>
    </>
  );
}
export function MarketTable({
  markets,
  compact = false,
}: {
  markets: Market[];
  compact?: boolean;
}) {
  const [stars, setStars] = useLocal<string[]>("works-7571-watchlist", []);
  return (
    <MarketTableView
      markets={markets}
      compact={compact}
      stars={stars}
      setStars={setStars}
    />
  );
}
export function MarketTableView({
  markets,
  compact = false,
  stars,
  setStars,
}: {
  markets: Market[];
  compact?: boolean;
  stars: string[];
  setStars: (stars: string[]) => void;
}) {
  return (
    <div className="table-scroll">
      <table className={"market-table " + (compact ? "compact" : "")}>
        <thead>
          <tr>
            <th aria-label="Watchlist" />
            <th>Market / underlying</th>
            <th>Maturity</th>
            <th>Implied APY</th>
            <th>Underlying APY</th>
            <th>
              Market size <small>Quote asset units</small>
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {markets.map((m) => (
            <tr key={m.vaultAddress}>
              <td>
                <button
                  className={
                    "star " + (stars.includes(m.vaultAddress) ? "selected" : "")
                  }
                  aria-label={`${stars.includes(m.vaultAddress) ? "Remove" : "Add"} ${m.tokenName} ${m.vaultAddress} ${stars.includes(m.vaultAddress) ? "from" : "to"} watchlist`}
                  onClick={() =>
                    setStars(
                      stars.includes(m.vaultAddress)
                        ? stars.filter((s) => s !== m.vaultAddress)
                        : [...stars, m.vaultAddress],
                    )
                  }
                >
                  <Star size={15} />
                </button>
              </td>
              <td>
                <Link
                  className="market-name"
                  href={"/markets/" + m.vaultAddress}
                >
                  <TokenIcon mint={m.underlyingAsset.mint} name={m.tokenName} />
                  <div>
                    <b>{m.tokenName}</b>
                    <small>Exponent · {m.platformName}</small>
                  </div>
                  <span className="token-type">Principal / Yield Rights</span>
                </Link>
              </td>
              <td>
                <Maturity market={m} />
              </td>
              <td className="num yield">
                {daysRemaining(m.maturityDateUnixTs) > 0
                  ? pct(m.impliedApy)
                  : "—"}
              </td>
              <td className="num">{pct(m.underlyingApy)}</td>
              <td className="num">
                {num(m.totalMarketSize)}
                <small>{m.quoteAsset.ticker}</small>
              </td>
              <td>
                <Link
                  className="row-action"
                  href={"/trade/" + m.vaultAddress}
                  aria-label={`View ${m.tokenName} trading`}
                >
                  Trade
                  <ArrowUpRight size={14} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export { MarketDiscovery as MarketExplorer } from "./market-discovery";

