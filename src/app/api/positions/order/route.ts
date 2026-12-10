import { positionOrder } from "@/lib/protocols/exponent-positions";
import { apiError, jsonBody } from "@/lib/http";
export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    return Response.json(await positionOrder(await jsonBody(req)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return apiError(e);
  }
}
