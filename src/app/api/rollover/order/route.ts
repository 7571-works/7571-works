import { rolloverOrder } from "@/lib/protocols/rollover";
import { apiError, jsonBody } from "@/lib/http";
export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    return Response.json(await rolloverOrder(await jsonBody(req)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}
