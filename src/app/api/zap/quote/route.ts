import { z } from "zod";
import { apiError, jsonBody } from "@/lib/http";
import { TOKENS } from "@/lib/solana";
import { toRaw, fromRaw } from "@/lib/analytics";
import { indicativeQuote } from "@/lib/protocols/jupiter";
import {
  zapSettlement,
  yieldQuote,
  yieldInput,
} from "@/lib/protocols/exponent-trading";
import type { ZapPlan } from "@/lib/zap";
export const maxDuration = 60;
const inputSchema = yieldInput
  .omit({ taker: true, side: true })
  .extend({ inputMint: z.enum([TOKENS[0].mint, TOKENS[1].mint]) });
export async function POST(req: Request) {
  try {
    const data = inputSchema.parse(await jsonBody(req));
    const input = TOKENS.find((t) => t.mint === data.inputMint)!;
    const amount = toRaw(data.amount, input.decimals);
    const settlement = await zapSettlement(data.vault);
    if (settlement.mint === TOKENS[0].mint)
      throw Error(
        "This market requires wrapped SOL settlement. Choose another market or use the trading terminal.",
      );
    const swapRequired = input.mint !== settlement.mint;
    const swap = swapRequired
      ? await indicativeQuote(input.mint, settlement.mint, amount.toString())
      : null;
    // Reserve the selected swap slippage when previewing the downstream leg.
    const budget = swap
      ? (BigInt(swap.outAmount) * BigInt(10000 - data.slippageBps)) / 10000n
      : amount;
    if (budget <= 0n) throw Error("Amount too small for this route.");
    const settlementAmount = fromRaw(budget.toString(), settlement.decimals);
    const quote = await yieldQuote({
      vault: data.vault,
      kind: data.kind,
      side: "Buy",
      amount: settlementAmount,
      slippageBps: data.slippageBps,
    });
    const plan: ZapPlan = {
      vault: data.vault,
      kind: data.kind,
      amount: data.amount,
      input,
      settlement,
      swapRequired,
      settlementAmount,
      expectedOutput: quote.outAmount,
      minimumOutput: quote.minOutAmount,
      outputDecimals: quote.decimals,
      slippageBps: data.slippageBps,
      fetchedAt: new Date().toISOString(),
      swapImpact: swap?.priceImpactPct,
      swapFeeBps: swap?.feeBps,
    };
    return Response.json(plan, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return apiError(e);
  }
}
