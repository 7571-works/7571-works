import { getMarkets } from "./protocols/exponent";
import { TOKENS } from "./solana";
export async function getSwapTokens() {
  const assets = (
    await getMarkets().catch(() => ({ markets: [] }))
  ).markets.map((m) => ({
    mint: m.underlyingAsset.mint,
    symbol: m.underlyingAsset.ticker,
    decimals: m.underlyingAsset.decimals,
  }));
  return [...new Map([...TOKENS, ...assets].map((t) => [t.mint, t])).values()];
}
