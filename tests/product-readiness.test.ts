import test from "node:test";
import assert from "node:assert/strict";
import { acceptedPrice, tokenUsdValue } from "../src/lib/prices";
import { RequestLimiter } from "../src/lib/rate-limit";
import { planLadder } from "../src/lib/strategy-plan";
import { poolValue } from "../src/lib/market-metrics";
import { toRaw } from "../src/lib/analytics";
import type { Market } from "../src/types/market";
test("prices exclude stale, low-confidence, future and invalid observations", () => {
  const now = 1800000000000;
  const valid = { price: 0.997, timestamp: now / 1000, confidence: 0.99 };
  assert.equal(acceptedPrice(valid, now)?.price, 0.997);
  for (const override of [
    { price: -1 },
    { confidence: 0.5 },
    { timestamp: now / 1000 - 3601 },
    { timestamp: now / 1000 + 61 },
  ])
    assert.equal(acceptedPrice({ ...valid, ...override }, now), null);
  assert.equal(tokenUsdValue("1000000", 6, valid), 0.997);
  assert.equal(tokenUsdValue("1000000", 6), null);
});
test("request limits isolate routes and recover after the window", () => {
  const limiter = new RequestLimiter(2);
  assert.equal(limiter.allow("one", 1, 0), true);
  assert.equal(limiter.allow("one", 1, 1), false);
  assert.equal(limiter.allow("two", 1, 1), true);
  assert.equal(limiter.allow("three", 1, 1), false);
  assert.equal(limiter.allow("one", 1, 60001), true);
});
const market = {
  vaultAddress: "vault",
  underlyingAsset: { mint: "mint", decimals: 6 },
  decimals: 6,
  tickSpace: 1000,
  maturityDateUnixTs: Date.now() / 1000 + 86400,
  marketStatus: "active",
  syExchangeRate: 1.2,
  ptPriceInAsset: 0.9,
} as Market;
test("ladder preserves every base unit and rejects mixed assets and unsupported markets", () => {
  const plan = planLadder(
    [
      market,
      { ...market, vaultAddress: "second" },
      { ...market, vaultAddress: "third" },
    ],
    "1.000001",
  );
  assert.equal(
    plan.reduce((sum, row) => sum + BigInt(toRaw(row.amount, 6)), 0n),
    1000001n,
  );
  assert.throws(() =>
    planLadder(
      [
        market,
        {
          ...market,
          underlyingAsset: { ...market.underlyingAsset, mint: "other" },
        },
      ],
      "1",
    ),
  );
  assert.throws(() => planLadder([{ ...market, tickSpace: null }], "1"));
  assert.throws(() => planLadder([{ ...market, maturityDateUnixTs: 1 }], "1"));
});
test("pool values convert raw PT and SY balances once and do not invent missing liquidity", () => {
  const pools = [
    {
      vault_address: "vault",
      is_active: true,
      sy_balance: 2000000,
      pt_balance: 1000000,
    },
  ];
  assert.equal(poolValue(market, pools), 3.3);
  assert.equal(poolValue(market, []), null);
  assert.equal(poolValue({ ...market, syExchangeRate: null }, pools), null);
  assert.equal(poolValue(market, [{ ...pools[0], is_active: false }]), null);
});
