import { checkRateLimit } from "@/lib/rate-limit";
import { positionBalances } from "@/lib/protocols/exponent-positions";
import { apiError } from "@/lib/http";
export const maxDuration = 60;
export async function GET(req: Request) {
  try {
    checkRateLimit(req, 20);
    const p = new URL(req.url).searchParams;
    return Response.json(
      await positionBalances(p.get("vault") || "", p.get("owner") || ""),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
