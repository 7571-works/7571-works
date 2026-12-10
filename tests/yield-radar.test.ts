import test from "node:test";
import assert from "node:assert/strict";
import { radarMarkets, type RadarFilters } from "../src/lib/yield-radar";
import type { Market } from "../src/types/market";
const now = 1700000000000;
const filters: RadarFilters = {
  search: "",
  denomination: "",
  maxDays: 36500,
  savedOnly: false,
  saved: [],
  sort: "yield",
};
function market(
  id: string,
  apy: number | null,
  days: number,
  ticker = "USDC",
): Market {
  return {
    vaultAddress: id,
    tokenName: id,
    impliedApy: apy,
    maturityDateUnixTs: now / 1000 + days * 86400,
    tickSpace: 1,
    quoteAsset: { ticker },
    underlyingAsset: { ticker },
    platformName: "Exponent",
  } as Market;
}
test("ranks missing yields last and excludes matured and unsupported pools", () => {
  const data = [
    market("unknown", null, 20),
    market("low", 0.01, 30),
    market("high", 0.12, 40),
    market("expired", 1, 0),
    { ...market("unsupported", 2, 10), tickSpace: null },
  ];
  assert.deepEqual(
    radarMarkets(data, filters, now).map((m) => m.vaultAddress),
    ["high", "low", "unknown"],
  );
  assert.equal(data[0].vaultAddress, "unknown");
});
test("combines denomination, maturity, search, and saved filters", () => {
  const data = [
    market("match", 0.1, 30),
    market("late", 0.2, 31),
    market("other", 0.3, 20, "SOL"),
  ];
  assert.deepEqual(
    radarMarkets(
      data,
      {
        ...filters,
        maxDays: 30,
        denomination: "USDC",
        search: " Exponent ",
        savedOnly: true,
        saved: ["match", "late", "other"],
      },
      now,
    ).map((m) => m.vaultAddress),
    ["match"],
  );
  assert.equal(
    radarMarkets(data, { ...filters, savedOnly: true }, now).length,
    0,
  );
});
test("nearest maturity ranking is independent of yield", () => {
  assert.deepEqual(
    radarMarkets(
      [market("later", 0.5, 90), market("soon", -0.1, 2)],
      { ...filters, sort: "maturity" },
      now,
    ).map((m) => m.vaultAddress),
    ["soon", "later"],
  );
});
