import { prepareOrder } from "@/lib/protocols/jupiter";
import { apiError, jsonBody } from "@/lib/http";
export async function POST(req: Request) {
  try {
    return Response.json(await prepareOrder(await jsonBody(req)));
  } catch (e) {
    return apiError(e);
  }
}
