export type StressInputs = {
  kind: "PT" | "YT"; quantity: number; currentPrice: number;
  redemption: number; notional: number; impliedApy: number; underlyingApy: number;
  maturityDays: number; holdingDays: number; rateShockPp: number; yieldShockPp: number;
  quoteUsd: number; priceShockPercent: number; recoveryLossPercent: number;
  liquidityHaircutPercent: number; tradingFeeBps: number; yieldFeeBps: number;
};
export function modelStress(x: StressInputs) {
  const { kind, ...numbers } = x;
  if (!["PT", "YT"].includes(kind) || !Object.values(numbers).every(Number.isFinite) ||
      x.quantity <= 0 || x.quantity > 1e12 || x.currentPrice <= 0 || x.currentPrice > 1e12 ||
      x.redemption <= 0 || x.redemption > 1e12 || x.notional <= 0 || x.notional > 1e12 ||
      x.maturityDays <= 0 || x.maturityDays > 3650 || x.holdingDays < 0 || x.holdingDays > x.maturityDays ||
      x.impliedApy <= -1 || x.impliedApy > 10 || x.underlyingApy <= -1 || x.underlyingApy > 10 ||
      Math.abs(x.rateShockPp) > 1000 || Math.abs(x.yieldShockPp) > 1000 ||
      x.quoteUsd <= 0 || x.quoteUsd > 1e12 || x.priceShockPercent < -100 || x.priceShockPercent > 1000 ||
      x.recoveryLossPercent < 0 || x.recoveryLossPercent > 100 ||
      x.liquidityHaircutPercent < 0 || x.liquidityHaircutPercent > 100 ||
      x.tradingFeeBps < 0 || x.tradingFeeBps >= 10000 || x.yieldFeeBps < 0 || x.yieldFeeBps >= 10000) return null;
  const exitApy = x.impliedApy + x.rateShockPp / 100;
  const futureYield = x.underlyingApy + x.yieldShockPp / 100;
  if (exitApy <= -1 || exitApy > 10 || futureYield <= -1 || futureYield > 10) return null;
  const remaining = x.maturityDays - x.holdingDays;
  const atMaturity = remaining === 0;
  const recovery = 1 - x.recoveryLossPercent / 100;
  const exitPrice = kind === "PT"
    ? x.redemption * recovery / Math.pow(1 + exitApy, remaining / 365)
    : atMaturity ? 0 : x.currentPrice * remaining / x.maturityDays * recovery;
  const income = kind === "YT"
    ? x.quantity * x.notional * Math.max(0, Math.expm1(Math.log1p(futureYield) * x.holdingDays / 365)) * (1 - x.yieldFeeBps / 10000) * recovery
    : 0;
  const gross = x.quantity * exitPrice;
  const liquidityCost = atMaturity ? 0 : gross * x.liquidityHaircutPercent / 100;
  const exitFee = atMaturity ? 0 : (gross - liquidityCost) * x.tradingFeeBps / 10000;
  const proceedsQuote = gross - liquidityCost - exitFee + income;
  const currentQuote = x.quantity * x.currentPrice;
  const stressedQuoteUsd = x.quoteUsd * (1 + x.priceShockPercent / 100);
  const currentUsd = currentQuote * x.quoteUsd;
  const proceedsUsd = proceedsQuote * stressedQuoteUsd;
  const pnlQuote = proceedsQuote - currentQuote;
  const pnlUsd = proceedsUsd - currentUsd;
  const result = { exitPrice, income, liquidityCost, exitFee, proceedsQuote, currentQuote, currentUsd, proceedsUsd, pnlQuote, pnlUsd, roi: pnlUsd / currentUsd, stressedQuoteUsd, remaining };
  return Object.values(result).every(Number.isFinite) ? result : null;
}
