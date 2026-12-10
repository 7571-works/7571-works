import { assertApyTrigger } from "@/lib/protocols/apy-trigger";
import { apiError, jsonBody } from "@/lib/http";
export async function POST(req: Request) {
  try {
    return Response.json(await assertApyTrigger(await jsonBody(req)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return apiError(e);
  }
}
