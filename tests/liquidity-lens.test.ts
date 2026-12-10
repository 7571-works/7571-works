import test from "node:test";
import assert from "node:assert/strict";
import { poolShare, poolCoverage } from "../src/lib/liquidity-lens";
test("trade sizing uses quote amounts and pool values", () => { assert.equal(poolShare(1000, 20000), 5); assert.equal(poolShare(30000, 20000), 150); });
test("missing and zero pool values never imply executable liquidity", () => { for (const value of [undefined, null, 0, -1, NaN, Infinity]) assert.equal(poolShare(100, value), null); });
test("invalid sizes are rejected", () => { for (const value of [0, -1, NaN, Infinity, 1e13]) assert.equal(poolShare(value, 1000), null); });
test("coverage distinguishes empty pools from unavailable data", () => { assert.equal(poolCoverage(0,1000),0); assert.equal(poolCoverage(null,1000),null); assert.equal(poolCoverage(1000,0),null); assert.equal(poolCoverage(2000,1000),200); });
