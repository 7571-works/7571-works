import {
  marketSchema,
  type MarketResponse,
  type Capability,
} from "@/types/market";
import { retryFetch } from "../retry-fetch";
import { poolMetricsSchema, poolValue } from "../market-metrics";
export const EXPONENT_API = "https://api.exponent.finance";
export const exponentCapabilities: Capability[] = [
  "Trade PT",
  "Trade YT",
  "Deposit liquidity",
  "Withdraw liquidity",
  "Split",
  "Merge",
  "Redeem",
  "Claim",
].map((operation) => ({
  operation,
  mode: "wallet",
  reason:
    operation === "Trade PT" || operation === "Trade YT"
      ? "Native supported CLMM execution after quote review, simulation and wallet approval."
      : "Native position management after onchain eligibility checks, simulation and wallet approval. Withdraw into the underlying asset or PT and SY; collect LP fees and configured token rewards.",
  url: "/trade",
}));
export async function exponentFetch(path: string, seconds = 60, options: { attempts?: number; timeoutMs?: number } = {}) {
  const r = await retryFetch(
    `${EXPONENT_API}${path}`,
    {
      ...(seconds > 0
        ? { next: { revalidate: seconds } }
        : { cache: "no-store" as const }),
    },
    { timeoutMs: 15000, ...options },
  );
  if (!r.ok) throw Error(`Exponent data service returned HTTP ${r.status}.`);
  return r.json();
}
export async function getMarkets(): Promise<MarketResponse> {
  const [raw, poolRaw] = await Promise.all([
    exponentFetch("/markets", 0, { attempts: 2, timeoutMs: 8000 }),
    exponentFetch("/clmm", 60, { attempts: 1, timeoutMs: 3000 }).catch(() => []),
  ]);
  if (!Array.isArray(raw))
    throw Error("Exponent returned an unexpected market response.");
  const parsed = raw.map((x) => marketSchema.safeParse(x));
  const markets = parsed.flatMap((x) => (x.success ? [x.data] : []));
  const pools = Array.isArray(poolRaw)
    ? poolRaw.flatMap((row) => {
        const result = poolMetricsSchema.safeParse(row);
        return result.success ? [result.data] : [];
      })
    : [];
  for (const market of markets) {
    market.clmmValueQuote = poolValue(market, pools);
    const matches = pools.filter(
      (pool) => pool.vault_address === market.vaultAddress && pool.is_active,
    );
    if (matches.length === 1) {
      market.lpFeeApy = matches[0].yield_rates?.tradingFeeApy;
      market.lpFeePeriod = matches[0].yield_rates?.tradingFeePeriodLabel;
    }
  }
  if (raw.length && !markets.length)
    throw Error("Market schema changed; data withheld.");
  return {
    markets,
    fetchedAt: new Date().toISOString(),
    source: EXPONENT_API + "/markets",
    rejected: raw.length - markets.length,
  };
}

