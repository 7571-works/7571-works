import { getSwapTokens } from "@/lib/swap-tokens";
import { apiError } from "@/lib/http";
export async function GET() {
  try {
    return Response.json(
      { tokens: await getSwapTokens() },
      { headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
