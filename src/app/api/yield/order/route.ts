import { yieldQuote } from "@/lib/protocols/exponent-trading";
import { apiError, jsonBody } from "@/lib/http";
export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    return Response.json(await yieldQuote(await jsonBody(req), true), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return apiError(e);
  }
}
