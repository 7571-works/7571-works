import test from "node:test";
import assert from "node:assert/strict";
import { zapReceiptAmount } from "../src/lib/zap";
const row = (
  amount: string,
  owner = "wallet",
  mint = "settlement",
  decimals = 6,
) => ({ owner, mint, uiTokenAmount: { amount, decimals } });
test("Zap uses received tokens, never an existing wallet balance", () => {
  assert.equal(
    zapReceiptAmount(
      [row("900000000")],
      [row("910123456")],
      "wallet",
      "settlement",
      6,
    ),
    "10.123456",
  );
});
test("Zap sums multiple owned accounts and excludes other owners and mints", () => {
  assert.equal(
    zapReceiptAmount(
      [row("1000000")],
      [
        row("1000000"),
        row("2000000"),
        row("9000000", "other"),
        row("8000000", "wallet", "other"),
      ],
      "wallet",
      "settlement",
      6,
    ),
    "2",
  );
});
test("Zap rejects empty, negative and mismatched-decimal receipts", () => {
  assert.throws(
    () => zapReceiptAmount([row("5")], [row("5")], "wallet", "settlement", 6),
    /No settlement/,
  );
  assert.throws(
    () => zapReceiptAmount([row("5")], [row("4")], "wallet", "settlement", 6),
    /No settlement/,
  );
  assert.throws(
    () =>
      zapReceiptAmount(
        [],
        [row("100", "wallet", "settlement", 9)],
        "wallet",
        "settlement",
        6,
      ),
    /decimals/,
  );
});
test("Zap preserves precision above the JavaScript safe integer limit", () => {
  assert.equal(
    zapReceiptAmount(
      [row("900719925474099300")],
      [row("900719925474099301")],
      "wallet",
      "settlement",
      6,
    ),
    "0.000001",
  );
});
