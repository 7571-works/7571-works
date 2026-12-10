import test from "node:test";
import assert from "node:assert/strict";
import { seal, unseal, orderInput } from "../src/lib/protocols/jupiter";
import { marketSchema } from "../src/types/market";
test("order authorization rejects changed payload and signature", () => {
  process.env.ORDER_SIGNING_SECRET = "test-only-not-a-real-credential-32-bytes";
  const t = seal({
    requestId: "test",
    messageHash: "abc",
    expiresAt: 100,
    taker: "public-address",
  });
  assert.equal(unseal(t).requestId, "test");
  assert.throws(() => unseal(t.replace(t[2], t[2] === "x" ? "y" : "x")));
  assert.throws(() => unseal(t.slice(0, -4)));
});
test("swap rejects same-token routes and unsafe slippage", () => {
  assert.equal(
    orderInput.safeParse({
      inputMint: "a",
      outputMint: "a",
      amount: "1",
      taker: "b",
      slippageBps: 50,
    }).success,
    false,
  );
  assert.equal(
    orderInput.safeParse({
      inputMint: "a",
      outputMint: "b",
      amount: "1",
      taker: "b",
      slippageBps: 10000,
    }).success,
    false,
  );
});
test("market schema cannot silently accept a changed data envelope", () => {
  assert.equal(marketSchema.safeParse({ price: 12 }).success, false);
});
