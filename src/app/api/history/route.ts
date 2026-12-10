import { checkRateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { exponentFetch } from "@/lib/protocols/exponent";
import { apiError } from "@/lib/http";
const address = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
export async function GET(req: Request) {
  try {
    checkRateLimit(req, 30);
    const u = new URL(req.url);
    const vault = address.parse(u.searchParams.get("vault"));
    const days = z.coerce
      .number()
      .int()
      .min(1)
      .max(90)
      .parse(u.searchParams.get("days") || 7);
    const data = await exponentFetch(
      `/implied-apy-chart?vaultAddress=${vault}&timeframeSeconds=${days * 86400}&limit=5000`,
      300,
    );
    return Response.json({
      data,
      source: "Exponent indexed observations",
      fetchedAt: new Date().toISOString(),
    });
  } catch (e) {
    return apiError(e);
  }
}
