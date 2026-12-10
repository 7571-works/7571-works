export function poolShare(amount: number, poolValue: number | null | undefined): number | null {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12 || poolValue == null || !Number.isFinite(poolValue) || poolValue <= 0) return null;
  const result = amount / poolValue * 100;
  return Number.isFinite(result) ? result : null;
}
export function poolCoverage(pool: number | null | undefined, market: number | null | undefined): number | null {
  return market != null && Number.isFinite(market) && market > 0 && pool != null && Number.isFinite(pool) && pool >= 0 ? pool / market * 100 : null;
}
