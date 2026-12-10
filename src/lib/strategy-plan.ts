import { toRaw, fromRaw } from "./analytics";
import type { Market } from "@/types/market";
export function planLadder(markets: Market[], budget: string) {
  if (!markets.length || markets.length > 8)
    throw Error("Select between one and eight markets.");
  const first = markets[0];
  if (
    markets.some(
      (m) =>
        m.underlyingAsset.mint !== first.underlyingAsset.mint ||
        m.underlyingAsset.decimals !== first.underlyingAsset.decimals,
    )
  )
    throw Error(
      "An executable ladder must use one underlying token. Select matching assets.",
    );
  if (
    markets.some(
      (m) =>
        m.maturityDateUnixTs * 1000 <= Date.now() ||
        m.tickSpace == null ||
        m.marketStatus !== "active",
    )
  )
    throw Error("Only active CLMM markets can be included.");
  const total = BigInt(toRaw(budget, first.underlyingAsset.decimals));
  const each = total / BigInt(markets.length);
  if (each <= 0n)
    throw Error("Budget is too small for this number of markets.");
  return markets.map((market, index) => ({
    market,
    amount: fromRaw(
      String(each + (index === 0 ? total % BigInt(markets.length) : 0n)),
      first.underlyingAsset.decimals,
    ),
  }));
}
