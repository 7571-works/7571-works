/** Deployed Exponent CLMM tick keys use APY parts per million. */
export function alignLiquidityRange(
  lowerApy: number,
  upperApy: number,
  spacing: number,
) {
  if (
    ![lowerApy, upperApy].every(Number.isFinite) ||
    lowerApy < 0 ||
    upperApy > 10 ||
    lowerApy >= upperApy
  )
    throw Error("Choose an increasing APY range between 0% and 1000%.");
  if (!Number.isSafeInteger(spacing) || spacing <= 0)
    throw Error("Pool tick spacing unavailable.");
  const lowerTick = Math.floor((lowerApy * 1e6) / spacing) * spacing;
  const upperTick = Math.ceil((upperApy * 1e6) / spacing) * spacing;
  return { lowerTick, upperTick };
}
