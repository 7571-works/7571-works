import { fromRaw, toRaw } from "./analytics";
import type { Market } from "@/types/market";
export type Settlement = { mint: string; symbol: string; decimals: number };
export type RolloverPlan = {
  source: string;
  target: string;
  amount: string;
  mode: "redeem" | "sell";
  settlement: Settlement;
  ptMint: string;
  sourceDecimals: number;
};
export function rolloverTargets(
  markets: Market[],
  source?: Market,
  now = Date.now(),
) {
  return markets
    .filter(
      (m) =>
        m.vaultAddress !== source?.vaultAddress &&
        m.tickSpace != null &&
        m.maturityDateUnixTs * 1000 > now,
    )
    .sort(
      (a, b) =>
        Number(b.baseTokenMint === source?.baseTokenMint) -
          Number(a.baseTokenMint === source?.baseTokenMint) ||
        (b.impliedApy ?? -Infinity) - (a.impliedApy ?? -Infinity),
    );
}
type Balance = {
  owner?: string;
  mint: string;
  uiTokenAmount: { amount: string; decimals: number };
};
export function rolloverProceeds(
  before: Balance[],
  after: Balance[],
  wallet: string,
  plan: RolloverPlan,
) {
  const delta = (mint: string, decimals: number) => {
    const sum = (rows: Balance[]) =>
      rows
        .filter((b) => b.owner === wallet && b.mint === mint)
        .reduce((n, b) => {
          if (b.uiTokenAmount.decimals !== decimals)
            throw Error("Receipt decimals mismatch.");
          return n + BigInt(b.uiTokenAmount.amount);
        }, 0n);
    return sum(after) - sum(before);
  };
  if (
    delta(plan.ptMint, plan.sourceDecimals) !==
    -toRaw(plan.amount, plan.sourceDecimals)
  )
    throw Error("Receipt does not match the selected PT exit amount.");
  const received = delta(plan.settlement.mint, plan.settlement.decimals);
  if (received <= 0n)
    throw Error("No settlement proceeds received by this wallet.");
  return fromRaw(received.toString(), plan.settlement.decimals);
}
// Browser-safe encoding for retaining the signed transaction ID before broadcast.
export function rolloverSignature(bytes: Uint8Array) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = bytes.reduce((value, byte) => value * 256n + BigInt(byte), 0n),
    result = "";
  while (n > 0n) {
    result = alphabet[Number(n % 58n)] + result;
    n /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    result = "1" + result;
  }
  return result;
}
