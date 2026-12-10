import assert from "node:assert/strict";
import { Connection, VersionedTransaction } from "@solana/web3.js";
const base = process.env.TEST_URL || "http://localhost:3001";
const r = await fetch(base + "/api/positions/order", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    vault: "66R3TcKjaUqxQwYV31BS4nD2s7YH4V7ENuvdwYbQMXCm",
    taker: "22nDnc1NhNZtE4hxwxsBipoZAUYmV8rYbToUpp6265Lv",
    position: "GHX4rNc4oS7n3f8jd3NHQ9bVxpK5sYocY3FrveJjaMpS",
    operation: "withdraw",
    withdrawOutput: "underlying",
    amount: "7229533157",
    slippageBps: 50,
  }),
});
const d = await r.json();
assert.equal(r.status, 200, JSON.stringify(d));
const tx = VersionedTransaction.deserialize(
  Buffer.from(d.transaction, "base64"),
);
assert.ok(tx.signatures.every((s) => s.every((b) => b === 0)));
const redeem = tx.message.compiledInstructions.find(
  (ix) =>
    tx.message.staticAccountKeys[ix.programIdIndex]?.toBase58() ===
      "ExponentnaRg3CQbW6dqQNZKXp7gtZ9DGMp1cwC4HAS7" && ix.data[0] === 0x27,
);
assert.ok(redeem);
const bytes = Buffer.from(redeem.data);
bytes.writeBigUInt64LE(bytes.readBigUInt64LE(1) - 1n, 1);
redeem.data = bytes;
// Deliberately leave one PT unit in the isolated account. Its mandatory close must reject.
const c = new Connection("https://api.mainnet-beta.solana.com", "confirmed");
const sim = await c.simulateTransaction(tx, { sigVerify: false });
assert.ok(sim.value.err);
assert.match(
  sim.value.logs.join(" "),
  /non-native account can only be closed if its balance is zero/i,
);
console.log(
  "Changed redemption amount rejected by mandatory empty-account close. No transaction signed or sent.",
);
