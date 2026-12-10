import test from "node:test";
import assert from "node:assert/strict";
import {
  modelYieldLab,
  decayPrice,
  type LabInputs,
} from "../src/lib/yield-lab";
const base: LabInputs = {
  investment: 1000,
  entryPrice: 0.1,
  notional: 1,
  futureApy: 0.1,
  maturityDays: 365,
  holdingDays: 365,
  exitPrice: 100,
  tradingFeeBps: 0,
  yieldFeeBps: 0,
};
test("YT expires with zero sale value and no principal redemption", () => {
  const r = modelYieldLab(base)!;
  assert.equal(r.sale, 0);
  assert.ok(Math.abs(r.income - 1000) < 1e-9);
  assert.ok(Math.abs(r.pnl) < 1e-9);
});
test("zero yield at maturity loses the complete budget", () => {
  const r = modelYieldLab({ ...base, futureApy: 0 })!;
  assert.equal(r.pnl, -1000);
  assert.equal(r.roi, -1);
});
test("entry and exit fees are applied once and budget includes entry fee", () => {
  const r = modelYieldLab({
    ...base,
    holdingDays: 0,
    exitPrice: 0.1,
    tradingFeeBps: 100,
  })!;
  assert.ok(Math.abs(r.quantity - 1000 / 0.101) < 1e-8);
  assert.ok(Math.abs(r.proceeds - (1000 * 0.99) / 1.01) < 1e-8);
  assert.equal(r.income, 0);
  assert.equal(r.breakeven, null);
});
test("breakeven solves back to zero P/L including fees and notional", () => {
  const x = {
    ...base,
    holdingDays: 180,
    exitPrice: 0.025,
    notional: 1.3,
    tradingFeeBps: 50,
    yieldFeeBps: 1000,
  };
  const r = modelYieldLab(x)!;
  const b = modelYieldLab({ ...x, futureApy: r.breakeven! })!;
  assert.ok(Math.abs(b.pnl) < 1e-8);
});
test("early exit includes only assumed sale proceeds plus accrued yield", () => {
  const r = modelYieldLab({ ...base, holdingDays: 0, exitPrice: 0.2 })!;
  assert.equal(r.sale, 2000);
  assert.equal(r.pnl, 1000);
  assert.equal(r.breakeven, 0);
});
test("invalid values and overlong holding periods cannot produce plausible outputs", () => {
  for (const patch of [
    { entryPrice: 0 },
    { notional: 0 },
    { holdingDays: 366 },
    { futureApy: -1 },
    { investment: Infinity },
    { tradingFeeBps: 10000 },
    { maturityDays: 0 },
    { investment: 1e300 },
  ])
    assert.equal(modelYieldLab({ ...base, ...patch }), null);
});
test("decay assumption reaches zero at expiry", () => {
  assert.equal(decayPrice(0.1, 45, 90), 0.05);
  assert.equal(decayPrice(0.1, 90, 90), 0);
});
