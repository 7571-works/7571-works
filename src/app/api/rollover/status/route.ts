import { z } from "zod";
import { apiError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { serverConnection } from "@/lib/solana";
export async function GET(req: Request) {
  try {
    checkRateLimit(req, 120);
    const params = new URL(req.url).searchParams;
    const signature = z
      .string()
      .regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/)
      .parse(params.get("signature"));
    const expiry = z.coerce
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .parse(params.get("expiry"));
    const c = serverConnection();
    const read = async () =>
      (
        await c.getSignatureStatuses([signature], {
          searchTransactionHistory: true,
        })
      ).value[0];
    let status = await read();
    if (
      !status &&
      expiry > 0 &&
      (await c.getBlockHeight("finalized")) > expiry
    ) {
      status = await read();
      if (!status)
        return Response.json(
          { err: "Expired without confirmation" },
          { headers: { "Cache-Control": "no-store" } },
        );
    }
    return Response.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
