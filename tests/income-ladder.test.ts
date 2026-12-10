import test from "node:test";
import assert from "node:assert/strict";
import { incomeLadder, spreadMaturities } from "../src/lib/income-ladder";
import type { Market } from "../src/types/market";
const now = 1700000000000;
const m = (id: string, days: number): Market =>
  ({
    vaultAddress: id,
    tokenName: id,
    maturityDateUnixTs: now / 1000 + days * 86400,
    tickSpace: 1000,
    marketStatus: "active",
  }) as Market;
test("equal allocations conserve every funding unit and sort by maturity", () => {
  const rows = incomeLadder(
    [m("late", 90), m("early", 10), m("mid", 40)],
    "1000.000001",
    6,
    undefined,
    now,
  );
  assert.equal(
    rows.reduce((n, r) => n + BigInt(r.rawAmount), 0n),
    1000000001n,
  );
  assert.deepEqual(
    rows.map((r) => r.market.vaultAddress),
    ["early", "mid", "late"],
  );
});
test("weighted allocations retain exact arithmetic above safe Number range", () => {
  const rows = incomeLadder(
    [m("a", 1), m("b", 2)],
    "9007199254.740993",
    6,
    [1, 2],
    now,
  );
  assert.equal(
    rows.reduce((n, r) => n + BigInt(r.rawAmount), 0n),
    9007199254740993n,
  );
  assert.equal(BigInt(rows[1].rawAmount), 2n * BigInt(rows[0].rawAmount));
});
test("rejects duplicate markets, same-day ladders and expired markets", () => {
  assert.throws(
    () => incomeLadder([m("a", 1), m("a", 2)], "100", 6, undefined, now),
    /only once/,
  );
  assert.throws(
    () => incomeLadder([m("a", 1), m("b", 1)], "100", 6, undefined, now),
    /different maturity/,
  );
  assert.throws(
    () => incomeLadder([m("a", 0), m("b", 2)], "100", 6, undefined, now),
    /active/,
  );
});
test("rejects invalid weights, unsupported pools and dust allocations", () => {
  for (const weights of [[0, 1], [1.5, 2], [1]])
    assert.throws(() =>
      incomeLadder([m("a", 1), m("b", 2)], "1", 6, weights, now),
    );
  assert.throws(() =>
    incomeLadder(
      [m("a", 1), { ...m("b", 2), tickSpace: null }],
      "1",
      6,
      undefined,
      now,
    ),
  );
  assert.throws(
    () => incomeLadder([m("a", 1), m("b", 2)], "0.000001", 6, undefined, now),
    /too small/,
  );
});
test("presets choose unique dates across available horizon with deterministic within-day choices", () => {
  const rows = spreadMaturities(
    [
      m("z", 1),
      m("a", 1),
      m("b", 30),
      m("c", 60),
      m("d", 90),
      m("e", 120),
      m("expired", -1),
    ],
    3,
    now,
  );
  assert.deepEqual(
    rows.map((m) => m.vaultAddress),
    ["a", "c", "e"],
  );
  assert.equal(spreadMaturities([m("a", 1), m("b", 2)], 6, now).length, 2);
});
