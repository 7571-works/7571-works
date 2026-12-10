import test from "node:test";
import assert from "node:assert/strict";
import { rolloverProceeds, rolloverTargets, rolloverSignature, type RolloverPlan } from "../src/lib/rollover";
import type { Market } from "../src/types/market";
const plan: RolloverPlan = { source: "source", target: "target", amount: "10", mode: "redeem", ptMint: "pt", sourceDecimals: 6, settlement: { mint: "base", symbol: "BASE", decimals: 6 } };
const balance = (mint: string, amount: string, owner = "wallet", decimals = 6) => ({ owner, mint, uiTokenAmount: { amount, decimals } });
test("rollover spends only confirmed net proceeds, excluding pre-existing funds", () => {
  assert.equal(rolloverProceeds([balance("pt", "15000000"), balance("base", "9000000000000000000")], [balance("pt", "5000000"), balance("base", "9000000000012345678")], "wallet", plan), "12.345678");
});
test("receipt must burn or sell exactly the selected PT amount", () => {
  for (const amount of ["0", "9999999", "11000000"]) assert.throws(() => rolloverProceeds([balance("pt", amount)], [balance("base", "1000000")], "wallet", plan), /PT exit amount/);
});
test("unrelated wallet transfers cannot fund rollover", () => {
  assert.throws(() => rolloverProceeds([balance("pt", "10000000")], [balance("base", "1000000", "someone-else")], "wallet", plan), /No settlement proceeds/);
});
test("zero proceeds and changed token decimals are rejected", () => {
  assert.throws(() => rolloverProceeds([balance("pt", "10000000"), balance("base", "5")], [balance("base", "5")], "wallet", plan), /No settlement proceeds/);
  assert.throws(() => rolloverProceeds([balance("pt", "10000000")], [balance("base", "1000000", "wallet", 9)], "wallet", plan), /decimals mismatch/);
});
test("receipt sums wallet-owned token accounts and ignores unrelated mints", () => {
  assert.equal(rolloverProceeds([balance("pt", "6000000"), balance("pt", "4000000")], [balance("base", "2000000"), balance("base", "3000000"), balance("other", "999")], "wallet", plan), "5");
});
test("destinations exclude source, expired and unsupported markets and prefer matching asset candidates", () => {
  const now = 1700000000000;
  const m = (id: string, base: string, days: number, apy: number) => ({ vaultAddress: id, baseTokenMint: base, maturityDateUnixTs: now/1000 + days*86400, tickSpace: 1, impliedApy: apy }) as Market;
  const source = m("source", "base", 0, 0);
  const rows = [source, m("expired", "base", -1, 1), m("other", "different", 30, .9), m("match", "base", 60, .1), { ...m("no-pool", "base", 5, .5), tickSpace: null }];
  assert.deepEqual(rolloverTargets(rows, source, now).map(m => m.vaultAddress), ["match", "other"]);
});
test("signed transaction ID encoding preserves leading zero bytes", () => {
  assert.equal(rolloverSignature(new Uint8Array([0, 0, 1])), "112");
  assert.equal(rolloverSignature(new Uint8Array([255])), "5Q");
});
