import { checkRateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { serverConnection } from "@/lib/solana";
import { apiError } from "@/lib/http";
export async function GET(req: Request) {
  try {
    checkRateLimit(req, 120);
    const sig = z
      .string()
      .regex(/^[1-9A-HJ-NP-Za-km-z]{80,90}$/)
      .parse(new URL(req.url).searchParams.get("signature"));
    const r = await serverConnection().getSignatureStatuses([sig], {
      searchTransactionHistory: true,
    });
    return Response.json(r.value[0], {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return apiError(e);
  }
}
