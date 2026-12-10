import { getMarkets } from "@/lib/protocols/exponent";
import { apiError } from "@/lib/http";
export async function GET() {
  try {
    return Response.json(await getMarkets(), {
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=60",
      },
    });
  } catch (e) {
    return apiError(e);
  }
}

