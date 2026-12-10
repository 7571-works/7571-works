import test from "node:test";
import assert from "node:assert/strict";
import { modelStress, type StressInputs } from "../src/lib/position-stress";
const base: StressInputs = {"kind":"PT","quantity":100,"currentPrice":0.98,"redemption":1,"notional":1,"impliedApy":0.1,"underlyingApy":0.08,"maturityDays":90,"holdingDays":90,"rateShockPp":0,"yieldShockPp":0,"quoteUsd":1,"priceShockPercent":0,"recoveryLossPercent":0,"liquidityHaircutPercent":0,"tradingFeeBps":0,"yieldFeeBps":0};
test("PT maturity uses redemption independent of rate shock and exit liquidity", () => {
 const x = modelStress({ ...base, rateShockPp: 20, liquidityHaircutPercent: 50, tradingFeeBps: 100 })!;
 assert.equal(x.proceedsQuote, 100); assert.equal(x.exitFee, 0); assert.equal(x.liquidityCost, 0);
});
test("higher exit yields reduce early-exit PT value", () => {
 assert.ok(modelStress({ ...base, holdingDays: 30, rateShockPp: 10 })!.proceedsQuote < modelStress({ ...base, holdingDays: 30 })!.proceedsQuote);
});
test("USD shock does not change quote-unit claim and can erase USD value", () => {
 const x = modelStress({ ...base, priceShockPercent: -100 })!;
 assert.equal(x.proceedsQuote, 100); assert.equal(x.proceedsUsd, 0); assert.equal(x.roi, -1);
});
test("zero yield at YT expiry loses the entire current value", () => {
 const x = modelStress({ ...base, kind: "YT", underlyingApy: 0 })!;
 assert.equal(x.exitPrice, 0); assert.equal(x.proceedsQuote, 0); assert.equal(x.roi, -1);
});
test("YT income compounds and fees are charged once", () => {
 const x = modelStress({ ...base, kind: "YT", maturityDays: 365, holdingDays: 365, underlyingApy: .1, yieldFeeBps: 1000 })!;
 assert.ok(Math.abs(x.income - 9) < 1e-10);
});
test("early YT value decays with time and liquidity costs apply only to sale", () => {
 const x = modelStress({ ...base, kind: "YT", currentPrice: .02, holdingDays: 45, underlyingApy: 0, liquidityHaircutPercent: 10, tradingFeeBps: 100 })!;
 assert.equal(x.exitPrice, .01); assert.ok(Math.abs(x.proceedsQuote - .891) < 1e-10);
});
test("full recovery loss eliminates principal and modeled yield", () => {
 for (const kind of ["PT", "YT"] as const) assert.equal(modelStress({ ...base, kind, recoveryLossPercent: 100 })!.proceedsQuote, 0);
});
test("invalid, unbounded and out-of-term inputs do not produce results", () => {
 for (const change of [{quantity: 0}, {holdingDays: 91}, {quoteUsd: NaN}, {impliedApy: -1}, {priceShockPercent: -101}, {tradingFeeBps: 10000}, {currentPrice: Infinity}, {rateShockPp: -110}]) assert.equal(modelStress({ ...base, ...change }), null);
});
