import test from "node:test";
import assert from "node:assert/strict";
import {
  triggerSchema,
  triggerState,
  savedTriggerSchema,
} from "../src/lib/apy-trigger";
import { seal, unseal } from "../src/lib/protocols/jupiter";
import type { Market } from "../src/types/market";
const now = 1700000000000;
const trigger = {
  vault: "A".repeat(32),
  direction: "gte" as const,
  targetPercent: 10,
  expiresAt: now + 60000,
};
const market = {
  vaultAddress: trigger.vault,
  impliedApy: 0.1,
  tickSpace: 1,
  marketStatus: "active",
  maturityDateUnixTs: now / 1000 + 86400,
} as Market;
const stamp = new Date(now).toISOString();
test("APY thresholds include equality and compare percent to fractional feed units", () => {
  assert.equal(triggerState(trigger, market, stamp, now), "Ready");
  assert.equal(
    triggerState(trigger, { ...market, impliedApy: 0.099 }, stamp, now),
    "Waiting",
  );
  assert.equal(
    triggerState({ ...trigger, direction: "lte" }, market, stamp, now),
    "Ready",
  );
  assert.equal(
    triggerState(
      { ...trigger, direction: "lte" },
      { ...market, impliedApy: 0.11 },
      stamp,
      now,
    ),
    "Waiting",
  );
});
test("ready status is not latched when APY moves back", () => {
  assert.equal(triggerState(trigger, market, stamp, now), "Ready");
  assert.equal(
    triggerState(trigger, { ...market, impliedApy: 0.05 }, stamp, now),
    "Waiting",
  );
});
test("stale, future, missing and nonfinite observations fail closed", () => {
  for (const date of [
    undefined,
    "invalid",
    new Date(now - 60001).toISOString(),
    new Date(now + 5001).toISOString(),
  ])
    assert.equal(triggerState(trigger, market, date, now), "Feed unavailable");
  for (const apy of [null, undefined, NaN, Infinity])
    assert.equal(
      triggerState(trigger, { ...market, impliedApy: apy }, stamp, now),
      "Feed unavailable",
    );
  assert.equal(
    triggerState(trigger, undefined, stamp, now),
    "Feed unavailable",
  );
});
test("expiry, maturity, inactive and mismatched markets cannot trigger", () => {
  assert.equal(
    triggerState({ ...trigger, expiresAt: now }, market, stamp, now),
    "Expired",
  );
  assert.equal(
    triggerState(
      trigger,
      { ...market, maturityDateUnixTs: now / 1000 },
      stamp,
      now,
    ),
    "Expired",
  );
  for (const change of [
    { marketStatus: "inactive" },
    { tickSpace: null },
    { vaultAddress: "B".repeat(32) },
  ])
    assert.equal(
      triggerState(trigger, { ...market, ...change }, stamp, now),
      "Feed unavailable",
    );
});
test("saved trigger validation rejects corrupted parameters", () => {
  for (const targetPercent of [NaN, Infinity, -1, 10001])
    assert.equal(
      triggerSchema.safeParse({ ...trigger, targetPercent }).success,
      false,
    );
  assert.equal(
    savedTriggerSchema.safeParse({ id: "bad", trigger }).success,
    false,
  );
});
test("authorization retains and authenticates the APY condition", () => {
  process.env.ORDER_SIGNING_SECRET =
    "test-only-trigger-secret-at-least-32-bytes";
  const token = seal({
    provider: "exponent",
    requestId: "test",
    messageHash: "abc",
    taker: "wallet",
    expiresAt: now + 30000,
    trigger,
  });
  assert.deepEqual(unseal(token).trigger, trigger);
  const [payload, signature] = token.split(".");
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  data.trigger.targetPercent = 0;
  assert.throws(() =>
    unseal(
      Buffer.from(JSON.stringify(data)).toString("base64url") + "." + signature,
    ),
  );
});
