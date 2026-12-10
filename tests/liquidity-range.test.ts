import { test } from "node:test";
import assert from "node:assert/strict";
import { alignLiquidityRange } from "../src/lib/liquidity-range";
test("deployed CLMM APY keys use parts per million and align outward", () => {
  assert.deepEqual(alignLiquidityRange(0.12, 0.19, 2500), {
    lowerTick: 120000,
    upperTick: 190000,
  });
  assert.deepEqual(alignLiquidityRange(0.121, 0.189, 2500), {
    lowerTick: 120000,
    upperTick: 190000,
  });
  const { lowerTick, upperTick } = alignLiquidityRange(0.01, 0.3, 2500);
  assert.equal(Math.round((lowerTick / 1e4) * 1e4), 10000);
  assert.equal(Math.round((upperTick / 1e4) * 1e4), 300000);
});
test("invalid ranges and tick spaces are rejected", () => {
  for (const args of [
    [NaN, 0.2, 2500],
    [0.2, 0.1, 2500],
    [-0.1, 0.1, 2500],
    [0.1, 0.2, 0],
    [0.1, 11, 2500],
  ])
    assert.throws(() =>
      alignLiquidityRange(...(args as [number, number, number])),
    );
});
