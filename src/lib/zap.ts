import { fromRaw } from "./analytics";
export type ZapPlan = {
  vault: string;
  kind: "PT" | "YT";
  amount: string;
  input: { mint: string; symbol: string; decimals: number };
  settlement: { mint: string; symbol: string; decimals: number };
  swapRequired: boolean;
  settlementAmount: string;
  expectedOutput: string;
  minimumOutput: string;
  outputDecimals: number;
  slippageBps: number;
  fetchedAt: string;
  swapImpact?: string;
  swapFeeBps?: number;
};
type Balance = {
  owner?: string;
  mint: string;
  uiTokenAmount: { amount: string; decimals: number };
};
// Only the confirmed transaction's net receipt is eligible for the next leg.
// Existing wallet tokens must never be swept into a Zap.
export function zapReceiptAmount(
  before: Balance[],
  after: Balance[],
  owner: string,
  mint: string,
  decimals: number,
) {
  const total = (rows: Balance[]) =>
    rows
      .filter((b) => b.owner === owner && b.mint === mint)
      .reduce((sum, b) => {
        if (b.uiTokenAmount.decimals !== decimals)
          throw Error("Receipt decimals mismatch.");
        return sum + BigInt(b.uiTokenAmount.amount);
      }, 0n);
  const received = total(after) - total(before);
  if (received <= 0n)
    throw Error("No settlement tokens received by this wallet.");
  return fromRaw(received.toString(), decimals);
}
