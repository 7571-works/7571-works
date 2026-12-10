// Read-only integration checks. Uses a public address solely for unsigned simulation.
// It does not load a private key, sign, or send a funded transaction.
import assert from "node:assert/strict";
import { VersionedTransaction } from "@solana/web3.js";
const base = process.env.TEST_URL || "http://localhost:3001";
const taker = process.env.SIMULATION_WALLET;
if (!taker)
  throw Error(
    "Set SIMULATION_WALLET to a public address with appropriate balances. No private key is used.",
  );
const vault =
  process.env.SIMULATION_VAULT ||
  "7f1PgxY3kGsPqLAKpwcduZkcBEhpjMz7U1iJ4pcCCzDy";
for (const [kind, side] of [
  ["PT", "Buy"],
  ["YT", "Buy"],
  ["PT", "Sell"],
  ["YT", "Sell"],
]) {
  const r = await fetch(base + "/api/yield/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      vault,
      kind,
      side,
      amount: side === "Buy" ? "0.001" : "0.01",
      slippageBps: 50,
      taker,
    }),
    signal: AbortSignal.timeout(120000),
  });
  const d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.equal(d.simulation, "passed");
  assert.ok(BigInt(d.outAmount) >= BigInt(d.minOutAmount));
  const tx = VersionedTransaction.deserialize(
    Buffer.from(d.transaction, "base64"),
  );
  assert.ok(tx.signatures.every((s) => s.every((b) => b === 0)));
  const reject = await fetch(base + "/api/swap/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      authorization: d.authorization,
      signedTransaction: d.transaction,
    }),
  });
  assert.match((await reject.json()).error, /signature missing/);
  console.log(
    `${side} ${kind}: unsigned simulation passed; unsigned relay rejected; units ${d.unitsConsumed}`,
  );
  await new Promise((r) => setTimeout(r, 2500));
}
const r = await fetch(base + "/api/swap/order", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    inputMint: "So11111111111111111111111111111111111111112",
    outputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    amount: "1000000",
    taker,
    slippageBps: 50,
  }),
});
const d = await r.json();
assert.equal(r.status, 200, JSON.stringify(d));
assert.equal(d.simulation, "passed");
console.log(
  "Jupiter: keyless order and unsigned simulation passed. No funded transactions submitted.",
);
