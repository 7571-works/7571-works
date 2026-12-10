import { checkRateLimit } from "@/lib/rate-limit";
import { indicativeQuote } from "@/lib/protocols/jupiter";
import { apiError } from "@/lib/http";
export async function GET(req: Request) {
  try {
    checkRateLimit(req, 30);
    const p = new URL(req.url).searchParams;
    return Response.json(
      await indicativeQuote(
        p.get("inputMint") || "",
        p.get("outputMint") || "",
        p.get("amount") || "",
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
