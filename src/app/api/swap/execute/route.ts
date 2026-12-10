import { assertApyTrigger } from "@/lib/protocols/apy-trigger";
import { z } from "zod";
import { jupiter } from "@/lib/protocols/jupiter";
import { apiError, jsonBody } from "@/lib/http";
import { validateSignedOrder, signatureBase58 } from "@/lib/transaction-auth";
import { serverConnection, MAINNET_GENESIS } from "@/lib/solana";
export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    const body = z
      .object({
        signedTransaction: z.string().max(5000),
        authorization: z.string().max(3000),
      })
      .parse(await jsonBody(req));
    const { order, tx } = validateSignedOrder(
      body.authorization,
      body.signedTransaction,
    );
    if (order.provider === "exponent") {
      const c = serverConnection();
      if ((await c.getGenesisHash()) !== MAINNET_GENESIS)
        throw Error("RPC network mismatch.");
      if (order.trigger) await assertApyTrigger(order.trigger);
      if (Date.now() >= order.expiresAt)
        throw Error(
          "Quote expired during condition check. Request a new quote.",
        );
      const signature = signatureBase58(tx.signatures[0]);
      try {
        await c.sendRawTransaction(tx.serialize(), {
          skipPreflight: false,
          preflightCommitment: "confirmed",
          maxRetries: 2,
        });
        return Response.json({ status: "Success", signature });
      } catch {
        return Response.json({
          status: "Unknown",
          signature,
          error:
            "Submission could not be confirmed. Inspect the receipt before retrying.",
        });
      }
    }
    const result = await jupiter("/execute", {
      method: "POST",
      body: JSON.stringify({
        signedTransaction: body.signedTransaction,
        requestId: order.requestId,
      }),
    });
    return Response.json(result);
  } catch (e) {
    return apiError(e);
  }
}
