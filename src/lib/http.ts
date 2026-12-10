import { NextResponse } from "next/server";
import { checkRateLimit, RateLimitError } from "./rate-limit";
export function apiError(error: unknown, status = 503) {
  if (error instanceof RateLimitError) status = 429;
  console.error(
    JSON.stringify({
      event: "api_error",
      status,
      name: error instanceof Error ? error.name : "UnknownError",
      at: new Date().toISOString(),
    }),
  );
  return NextResponse.json(
    {
      error:
        error instanceof Error
          ? error.message
          : "Service unavailable. Try again.",
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 429 ? { "Retry-After": "60" } : {}),
      },
    },
  );
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin)
    throw Error("Cross-origin request denied.");
}
export async function jsonBody(req: Request) {
  sameOrigin(req);
  checkRateLimit(req);
  const reader = req.body?.getReader();
  if (!reader) throw Error("Request body is required.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 20000) {
      await reader.cancel();
      throw Error("Request too large.");
    }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return JSON.parse(text);
}
