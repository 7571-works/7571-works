// CLMM integer math can leave a few raw units unspent. Bound dust in both
// absolute units and relative size; never turn a liquidity shortfall into a fill.
export function isRoundingOnlyRemainder(requested: number, consumed: number) {
  if (
    !Number.isFinite(requested) ||
    !Number.isFinite(consumed) ||
    requested <= 0 ||
    consumed <= 0
  )
    return false;
  return Math.abs(requested - consumed) <= Math.min(16, requested / 10000);
}
