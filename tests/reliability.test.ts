import test from "node:test";
import assert from "node:assert/strict";
import { waitForReceipt } from "../src/lib/confirmation";
import { retryFetch } from "../src/lib/retry-fetch";
import { isRoundingOnlyRemainder } from "../src/lib/quote-rounding";

test("PT quote accepts observed four-unit dust but rejects insufficient liquidity", () => {
  assert.equal(isRoundingOnlyRemainder(1_000_000, 999_996), true);
  assert.equal(isRoundingOnlyRemainder(1_000_000, 999_900), false);
  assert.equal(isRoundingOnlyRemainder(10, 6), false);
  assert.equal(isRoundingOnlyRemainder(1_000_000, 0), false);
  assert.equal(isRoundingOnlyRemainder(Infinity, Infinity), false);
});

test("confirmation recovers from RPC failure and missing/processed receipts", async () => {
  let reads = 0;
  const result = await waitForReceipt(
    async () => {
      reads++;
      if (reads === 1) throw Error("HTTP 429");
      if (reads === 2) return null;
      return {
        err: null,
        confirmationStatus: reads === 3 ? "processed" : "confirmed",
      };
    },
    { attempts: 5, delay: async () => {} },
  );
  assert.equal(result, "confirmed");
  assert.equal(reads, 4);
});

test("confirmation does not label an unavailable receipt successful or failed", async () => {
  assert.equal(
    await waitForReceipt(
      async () => {
        throw Error("offline");
      },
      {
        attempts: 3,
        delay: async () => {},
      },
    ),
    "pending",
  );
});

test("an onchain execution error fails even if confirmation status is confirmed", async () => {
  await assert.rejects(
    waitForReceipt(async () => ({
      err: { InstructionError: [1, "Custom"] },
      confirmationStatus: "confirmed",
    })),
    /failed onchain/,
  );
});

test("read retry recovers from rate limit and connection reset", async () => {
  let calls = 0;
  const r = await retryFetch(
    "https://example.invalid",
    {},
    {
      sleep: async () => {},
      fetcher: async () => {
        calls++;
        if (calls === 1) return new Response("busy", { status: 429 });
        if (calls === 2) throw Error("ECONNRESET");
        return Response.json({ ok: true });
      },
    },
  );
  assert.equal(r.status, 200);
  assert.equal(calls, 3);
});

test("single-attempt execution transport never replays a failed request", async () => {
  let calls = 0;
  await assert.rejects(
    retryFetch(
      "https://example.invalid",
      { method: "POST" },
      {
        attempts: 1,
        fetcher: async () => {
          calls++;
          throw Error("offline");
        },
      },
    ),
    /offline/,
  );
  assert.equal(calls, 1);
});
