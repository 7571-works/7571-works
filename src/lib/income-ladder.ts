import { fromRaw, toRaw } from "./analytics";
import type { Market } from "@/types/market";
export function incomeLadder(
  markets: Market[],
  budget: string,
  decimals: number,
  weights?: number[],
  now = Date.now(),
) {
  if (markets.length < 2 || markets.length > 6)
    throw Error("Choose two to six markets.");
  if (new Set(markets.map((m) => m.vaultAddress)).size !== markets.length)
    throw Error("Each market can appear only once.");
  if (
    markets.some(
      (m) =>
        m.maturityDateUnixTs * 1000 <= now ||
        m.tickSpace == null ||
        m.marketStatus !== "active",
    )
  )
    throw Error("Choose active, unexpired CLMM markets.");
  if (
    new Set(markets.map((m) => Math.floor(m.maturityDateUnixTs / 86400))).size <
    2
  )
    throw Error("Choose at least two different maturity dates.");
  const w = weights || markets.map(() => 1);
  if (
    w.length !== markets.length ||
    w.some((n) => !Number.isInteger(n) || n <= 0 || n > 10000)
  )
    throw Error("Each allocation must be a positive whole-number weight.");
  const total = toRaw(budget, decimals),
    sum = BigInt(w.reduce((a, b) => a + b, 0));
  const allocations = w.map((n) => (total * BigInt(n)) / sum);
  // Distribute residual base units deterministically; never lose budget to rounding.
  let remainder = total - allocations.reduce((a, b) => a + b, 0n);
  for (let i = 0; remainder > 0n; i++, remainder--)
    allocations[i % allocations.length]++;
  if (allocations.some((n) => n <= 0n))
    throw Error("Budget is too small for these allocations.");
  return markets
    .map((market, i) => ({
      market,
      amount: fromRaw(String(allocations[i]), decimals),
      rawAmount: String(allocations[i]),
      share: w[i] / Number(sum),
    }))
    .sort((a, b) => a.market.maturityDateUnixTs - b.market.maturityDateUnixTs);
}
export function spreadMaturities(
  markets: Market[],
  count: number,
  now = Date.now(),
) {
  const byDate = new Map<number, Market>();
  for (const m of [...markets].sort((a, b) =>
    a.tokenName.localeCompare(b.tokenName),
  )) {
    if (
      m.marketStatus !== "active" ||
      m.tickSpace == null ||
      m.maturityDateUnixTs * 1000 <= now
    )
      continue;
    const day = Math.floor(m.maturityDateUnixTs / 86400);
    if (!byDate.has(day)) byDate.set(day, m);
  }
  const dates = [...byDate.values()].sort(
    (a, b) => a.maturityDateUnixTs - b.maturityDateUnixTs,
  );
  const n = Math.min(Math.max(2, Math.floor(count)), 6, dates.length);
  if (n < 2) return dates;
  return Array.from(
    { length: n },
    (_, i) => dates[Math.round((i * (dates.length - 1)) / (n - 1))],
  );
}
