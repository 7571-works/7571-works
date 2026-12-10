export const YEAR_DAYS = 365;
export function daysRemaining(maturity: number, now = Date.now()) {
  return Math.max(0, (maturity * 1000 - now) / 86400000);
}
export function fixedApy(price: number, redemption: number, days: number) {
  if (
    ![price, redemption, days].every(Number.isFinite) ||
    price <= 0 ||
    redemption <= 0 ||
    days <= 0
  )
    return null;
  const value = Math.expm1((Math.log(redemption / price) * 365) / days);
  return Number.isFinite(value) ? value : null;
}
export function ptValue(redemption: number, apy: number, days: number) {
  if (
    ![redemption, apy, days].every(Number.isFinite) ||
    redemption <= 0 ||
    apy <= -1 ||
    days < 0
  )
    return null;
  return redemption / Math.pow(1 + apy, days / 365);
}
export function yieldScenario(
  investment: number,
  entry: number,
  apy: number,
  days: number,
  feeBps = 0,
) {
  if (
    ![investment, entry, apy, days, feeBps].every(Number.isFinite) ||
    investment < 0 ||
    entry <= 0 ||
    apy <= -1 ||
    days <= 0 ||
    feeBps < 0 ||
    feeBps >= 10000
  )
    return null;
  const exposure = investment / entry,
    yieldPerUnit = Math.max(0, Math.pow(1 + apy, days / 365) - 1);
  const proceeds = exposure * yieldPerUnit * (1 - feeBps / 10000);
  const result = {
    exposure,
    proceeds,
    pnl: proceeds - investment,
    breakEven:
      Math.pow(1 + entry / (1 - feeBps / 10000), 365 / Math.max(days, 0.0001)) -
      1,
  };
  return Object.values(result).every(Number.isFinite) ? result : null;
}
export function toRaw(value: string, decimals: number): bigint {
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 18 ||
    !/^\d+(\.\d+)?$/.test(value)
  )
    throw Error("Enter a positive decimal amount.");
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > decimals)
    throw Error(`Use at most ${decimals} decimal places.`);
  const raw =
    BigInt(whole) * 10n ** BigInt(decimals) +
    BigInt(fraction.padEnd(decimals, "0") || "0");
  if (raw <= 0n || raw > 18446744073709551615n)
    throw Error("Amount is outside the token range.");
  return raw;
}
export function fromRaw(raw: string, decimals: number) {
  const n = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  return `${n / base}${decimals ? "." + (n % base).toString().padStart(decimals, "0").replace(/0+$/, "") : ""}`.replace(
    /\.$/,
    "",
  );
}
export const pct = (n: number | null | undefined) =>
  n == null ? "—" : `${(n * 100).toFixed(2)}%`;
export const num = (n: number | null | undefined, digits = 2) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { maximumFractionDigits: digits });
export const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
