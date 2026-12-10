import test from "node:test";
import assert from "node:assert/strict";
import {
  toRaw,
  fromRaw,
  fixedApy,
  ptValue,
  yieldScenario,
  daysRemaining,
} from "../src/lib/analytics";
test("token arithmetic preserves precision above Number safe integer", () => {
  assert.equal(toRaw("9007199.254740993", 9), 9007199254740993n);
  assert.equal(fromRaw("9007199254740993", 9), "9007199.254740993");
  assert.equal(fromRaw("1000000", 6), "1");
});
test("rejects scientific notation, negative, zero, overprecision and u64 overflow", () => {
  for (const v of ["1e3", "-1", "0", "1.0000001", "18446744073709551616"])
    assert.throws(() => toRaw(v, 6));
});
test("annualized fixed yield uses explicit redemption units", () => {
  assert.ok(Math.abs(fixedApy(0.8, 1, 365)! - 0.25) < 1e-10);
  assert.ok(Math.abs(fixedApy(2, 2.2, 365)! - 0.1) < 1e-10);
  assert.equal(fixedApy(1, 1, 0), null);
  assert.equal(fixedApy(0, 1, 30), null);
});
test("discount calculation inverts annualized yield", () => {
  const price = ptValue(1.2, 0.08, 123)!;
  assert.ok(Math.abs(fixedApy(price, 1.2, 123)! - 0.08) < 1e-10);
});
test("YT expires with no principal and zero yield loses investment", () => {
  assert.equal(yieldScenario(100, 0.05, 0, 365)?.pnl, -100);
  assert.ok(Math.abs(yieldScenario(100, 0.05, 0.05, 365)!.pnl) < 1e-9);
  assert.equal(yieldScenario(100, 0, 0.05, 90), null);
});
test("fees reduce estimated proceeds; maturity floors at zero", () => {
  assert.ok(
    yieldScenario(100, 0.05, 0.1, 365, 1000)!.proceeds <
      yieldScenario(100, 0.05, 0.1, 365, 0)!.proceeds,
  );
  assert.equal(daysRemaining(100, 200000), 0);
});
test("YT model rejects undefined horizons and caps an unlevered loss", () => {
  assert.equal(yieldScenario(100, 0.05, 0.1, 0), null);
  assert.equal(yieldScenario(100, 0.05, 0.1, 30, 10000), null);
  assert.equal(yieldScenario(100, 0.05, -0.1, 365)?.pnl, -100);
});
