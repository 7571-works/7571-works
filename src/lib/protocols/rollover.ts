import { z } from "zod";
import { rolloverSource, positionOrder } from "./exponent-positions";
import { zapSettlement, yieldQuote } from "./exponent-trading";
import { serverConnection, MAINNET_GENESIS, TOKENS } from "../solana";
import { fromRaw, toRaw } from "../analytics";
import { rolloverProceeds, type RolloverPlan } from "../rollover";
const address = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
export const rolloverInput = z.object({
  source: address,
  target: address,
  amount: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .max(40),
});
export const receiptInput = rolloverInput.extend({
  wallet: address,
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/),
});
export const orderInput = rolloverInput.extend({
  taker: address,
  stage: z.enum(["exit", "enter"]),
  slippageBps: z.number().int().min(1).max(300),
  signature: z
    .string()
    .regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/)
    .optional(),
});
export async function rolloverPlan(raw: unknown): Promise<RolloverPlan> {
  const input = rolloverInput.parse(raw);
  if (input.source === input.target)
    throw Error("Choose a different destination market.");
  const [source, target] = await Promise.all([
    rolloverSource(input.source),
    zapSettlement(input.target),
  ]);
  toRaw(input.amount, source.decimals);
  if (source.mint !== target.mint || source.decimals !== target.decimals)
    throw Error(
      "These markets settle in different assets. Choose a destination with the same settlement token.",
    );
  if (source.mint === TOKENS[0].mint)
    throw Error(
      "Wrapped SOL rollover is not supported yet. Use the trading terminal for this market.",
    );
  return {
    ...input,
    mode: source.matured ? "redeem" : "sell",
    settlement: target,
    ptMint: source.ptMint,
    sourceDecimals: source.decimals,
  };
}
export async function rolloverReceipt(raw: unknown) {
  const input = receiptInput.parse(raw);
  // Receipt recovery must remain available even if the target matures or its quote route disappears.
  const source = await rolloverSource(input.source);
  const plan: RolloverPlan = {
    ...input,
    mode: source.matured ? "redeem" : "sell",
    settlement: source,
    ptMint: source.ptMint,
    sourceDecimals: source.decimals,
  };
  const c = serverConnection();
  if ((await c.getGenesisHash()) !== MAINNET_GENESIS)
    throw Error("RPC network mismatch.");
  const tx = await c.getParsedTransaction(input.signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx?.meta)
    throw Error(
      "Exit receipt is pending. Check again; do not repeat the exit.",
    );
  if (tx.meta.err)
    throw Error("Exit failed onchain. No rollover purchase was submitted.");
  if (
    !tx.transaction.message.accountKeys.some(
      (k) => k.signer && k.pubkey.toBase58() === input.wallet,
    )
  )
    throw Error("Receipt wallet mismatch.");
  return {
    amount: rolloverProceeds(
      tx.meta.preTokenBalances || [],
      tx.meta.postTokenBalances || [],
      input.wallet,
      plan,
    ),
    settlement: plan.settlement,
  };
}
export async function rolloverOrder(raw: unknown) {
  const input = orderInput.parse(raw);
  const plan = await rolloverPlan(input);
  if (input.stage === "exit" && plan.mode === "redeem") {
    const order = await positionOrder({
      vault: input.source,
      taker: input.taker,
      operation: "redeem",
      amount: input.amount,
      slippageBps: input.slippageBps,
    });
    return { ...order, mode: plan.mode };
  }
  const amount =
    input.stage === "enter"
      ? (
          await rolloverReceipt({
            ...input,
            wallet: input.taker,
            signature: input.signature,
          })
        ).amount
      : input.amount;
  const order = await yieldQuote(
    {
      vault: input.stage === "exit" ? input.source : input.target,
      kind: "PT",
      side: input.stage === "exit" ? "Sell" : "Buy",
      amount,
      taker: input.taker,
      slippageBps: input.slippageBps,
    },
    true,
  );
  if (
    input.stage === "exit" &&
    "simulatedInAmount" in order &&
    BigInt(order.simulatedInAmount) !== toRaw(input.amount, plan.sourceDecimals)
  )
    throw Error(
      "The exit route cannot fill the exact PT amount. Try a smaller amount.",
    );
  return {
    ...order,
    mode: plan.mode,
    changes: [
      {
        symbol: order.inputSymbol,
        amount:
          "-" +
          ("simulatedInAmount" in order
            ? order.simulatedInAmount
            : order.inAmount),
        decimals: order.decimals,
      },
      {
        symbol: order.outputSymbol,
        amount: order.outAmount,
        decimals: order.decimals,
      },
    ],
    note: `Minimum output: ${fromRaw(order.minOutAmount, order.decimals)} ${order.outputSymbol} units. ${order.settlementNote || ""}`,
  };
}
