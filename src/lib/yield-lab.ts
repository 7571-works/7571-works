export type LabInputs = {
  investment: number;
  entryPrice: number;
  notional: number;
  futureApy: number;
  maturityDays: number;
  holdingDays: number;
  exitPrice: number;
  tradingFeeBps: number;
  yieldFeeBps: number;
};
export function modelYieldLab(x: LabInputs) {
  if (
    !Object.values(x).every(Number.isFinite) ||
    x.investment <= 0 ||
    x.investment > 1e15 ||
    x.entryPrice < 1e-12 ||
    x.entryPrice > 1e15 ||
    x.notional <= 0 ||
    x.notional > 1e12 ||
    x.futureApy < 0 ||
    x.futureApy > 10 ||
    x.maturityDays <= 0 ||
    x.maturityDays > 3650 ||
    x.holdingDays < 0 ||
    x.holdingDays > x.maturityDays ||
    x.exitPrice < 0 ||
    x.exitPrice > 1e15 ||
    x.tradingFeeBps < 0 ||
    x.tradingFeeBps >= 10000 ||
    x.yieldFeeBps < 0 ||
    x.yieldFeeBps >= 10000
  )
    return null;
  const fee = x.tradingFeeBps / 10000;
  const yieldKeep = 1 - x.yieldFeeBps / 10000;
  const quantity = x.investment / (x.entryPrice * (1 + fee));
  const entryFee = quantity * x.entryPrice * fee;
  const growth = Math.expm1((Math.log1p(x.futureApy) * x.holdingDays) / 365);
  const income = quantity * x.notional * growth * yieldKeep;
  const expiry = x.holdingDays >= x.maturityDays;
  const saleGross = expiry ? 0 : quantity * x.exitPrice;
  const exitFee = saleGross * fee;
  const sale = saleGross - exitFee;
  const proceeds = income + sale;
  const pnl = proceeds - x.investment;
  const needed = Math.max(0, x.investment - sale);
  const breakeven =
    needed === 0
      ? 0
      : x.holdingDays === 0
        ? null
        : Math.expm1(
            (Math.log1p(needed / (quantity * x.notional * yieldKeep)) * 365) /
              x.holdingDays,
          );
  if (![quantity, entryFee, income, sale, proceeds, pnl].every(Number.isFinite))
    return null;
  return {
    quantity,
    income,
    sale,
    proceeds,
    pnl,
    roi: pnl / x.investment,
    entryFee,
    exitFee,
    expiry,
    breakeven:
      breakeven != null && Number.isFinite(breakeven) ? breakeven : null,
  };
}
export function decayPrice(entry: number, holding: number, maturity: number) {
  return maturity > 0 ? Math.max(0, entry * (1 - holding / maturity)) : 0;
}
