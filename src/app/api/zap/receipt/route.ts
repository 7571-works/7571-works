import { z } from "zod";
import { apiError, jsonBody } from "@/lib/http";
import { serverConnection, MAINNET_GENESIS } from "@/lib/solana";
import { zapSettlement } from "@/lib/protocols/exponent-trading";
import { zapReceiptAmount } from "@/lib/zap";
export const maxDuration = 60;
const schema = z.object({
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/),
  wallet: z.string().min(32).max(44),
  vault: z.string().min(32).max(44),
});
export async function POST(req: Request) {
  try {
    const { signature, wallet, vault } = schema.parse(await jsonBody(req));
    const c = serverConnection();
    if ((await c.getGenesisHash()) !== MAINNET_GENESIS)
      throw Error("RPC network mismatch.");
    const tx = await c.getParsedTransaction(signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    if (!tx?.meta)
      throw Error(
        "Receipt is not available yet. Check again shortly; do not repeat the swap.",
      );
    if (tx.meta.err)
      throw Error(
        "Funding transaction failed onchain. No yield purchase was submitted.",
      );
    if (
      !tx.transaction.message.accountKeys.some(
        (k) => k.signer && k.pubkey.toBase58() === wallet,
      )
    )
      throw Error("Receipt wallet mismatch.");
    const settlement = await zapSettlement(vault);
    const amount = zapReceiptAmount(
      tx.meta.preTokenBalances || [],
      tx.meta.postTokenBalances || [],
      wallet,
      settlement.mint,
      settlement.decimals,
    );
    return Response.json(
      { amount, settlement },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
