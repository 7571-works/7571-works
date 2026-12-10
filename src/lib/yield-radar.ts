import type { Market } from "@/types/market";
export type RadarFilters = {
  search: string;
  denomination: string;
  maxDays: number;
  savedOnly: boolean;
  saved: string[];
  sort: "yield" | "maturity";
};
export function radarMarkets(
  markets: Market[],
  filters: RadarFilters,
  now = Date.now(),
) {
  return markets
    .filter((m) => {
      const days = (m.maturityDateUnixTs * 1000 - now) / 86400000;
      return (
        days > 0 &&
        m.tickSpace != null &&
        days <= filters.maxDays &&
        (!filters.denomination ||
          m.quoteAsset.ticker === filters.denomination) &&
        (!filters.savedOnly || filters.saved.includes(m.vaultAddress)) &&
        `${m.tokenName} ${m.underlyingAsset.ticker} ${m.platformName}`
          .toLowerCase()
          .includes(filters.search.toLowerCase().trim())
      );
    })
    .sort((a, b) =>
      filters.sort === "maturity"
        ? a.maturityDateUnixTs - b.maturityDateUnixTs
        : (b.impliedApy ?? -Infinity) - (a.impliedApy ?? -Infinity) ||
          a.maturityDateUnixTs - b.maturityDateUnixTs,
    );
}
