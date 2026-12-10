// Public addresses only. No wallet private key, wallet signature or funded transaction submission.
import assert from "node:assert/strict";
import { VersionedTransaction } from "@solana/web3.js";
const base = process.env.TEST_URL || "http://localhost:3001";
const taker = process.env.SIMULATION_WALLET;
if (!taker) throw Error("SIMULATION_WALLET public address is required.");
const vault =
  process.env.SIMULATION_VAULT ||
  "7f1PgxY3kGsPqLAKpwcduZkcBEhpjMz7U1iJ4pcCCzDy";
const balancesResponse = await fetch(
  `${base}/api/positions?vault=${vault}&owner=${taker}`,
);
const balances = await balancesResponse.json();
assert.equal(balancesResponse.status, 200, JSON.stringify(balances));
assert.equal(balances.positionsError, null, JSON.stringify(balances));
console.log("Balances:", balances);
const jobs = [
  { operation: "split", amount: "0.001" },
  { operation: "merge", amount: "0.001" },
  { operation: "deposit", amount: "0.01", lowerApy: 0.12, upperApy: 0.19 },
  {
    operation: "claim",
    taker:
      process.env.CLAIM_SIMULATION_WALLET ||
      "123MZZkq2C7X23wbfpCKVCbyTF2D87nVeFzXQbj7bw2h",
  },
  {
    operation: "redeem",
    amount: "0.001",
    vault: "66R3TcKjaUqxQwYV31BS4nD2s7YH4V7ENuvdwYbQMXCm",
    taker:
      process.env.REDEEM_SIMULATION_WALLET ||
      "124FoCk18gb7NjQ6VnVjEH4yGNUw6cFnvP3HTp7KX8uE",
  },
];
assert.ok(
  balances.positions[0],
  "A public LP position is required for withdrawal simulation",
);
if (balances.positions[0])
  jobs.push({
    operation: "withdraw",
    position: balances.positions[0].address,
    amount: (BigInt(balances.positions[0].balance) / 1000n).toString(),
  });
jobs.push(
  ...["7229533157", "7229533157001"].map((amount) => ({
    operation: "withdraw",
    withdrawOutput: "underlying",
    vault: "66R3TcKjaUqxQwYV31BS4nD2s7YH4V7ENuvdwYbQMXCm",
    taker: "22nDnc1NhNZtE4hxwxsBipoZAUYmV8rYbToUpp6265Lv",
    position: "GHX4rNc4oS7n3f8jd3NHQ9bVxpK5sYocY3FrveJjaMpS",
    amount,
  })),
  {
    operation: "withdraw",
    withdrawOutput: "underlying",
    position: balances.positions[0].address,
    amount: (BigInt(balances.positions[0].balance) / 1000n).toString(),
  },
  { operation: "lp-fees", position: balances.positions[0].address },
  {
    operation: "lp-reward",
    vault: "Cmry6B5824MGAKrtL2u7YG9PiLZLoTBWs8hVaCJeUFaH",
    taker: "27oxVYSykYQmMEZRNWUATqj6vsinLKHDzKDxzFJSVDqQ",
    position: "22q33UdRW5wQmdGHso39bZmiMt2p72rHb5kNB658i7B1",
    rewardId: "farm:0",
  },
);
for (const job of jobs) {
  const r = await fetch(base + "/api/positions/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vault, taker, slippageBps: 50, ...job }),
    signal: AbortSignal.timeout(120000),
  });
  const d = await r.json();
  console.log(
    job.operation,
    r.status,
    d.error || { changes: d.changes, minimum: d.minimum },
  );
  // Public fixtures can be claimed by their actual owners between test runs.
  if (job.operation === "claim" && /No claimable amount/.test(d.error || "")) {
    assert.equal(d.transaction, undefined);
    continue;
  }
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.equal(d.simulation, "passed");
  if (job.operation === "redeem")
    assert.ok(
      d.changes.every((c) => !c.symbol.startsWith("YT")),
      "Matured redemption must not burn YT",
    );
  if (job.withdrawOutput === "underlying") {
    assert.ok(
      d.changes.some(
        (c) => c.symbol === balances.baseSymbol && BigInt(c.amount) > 0n,
      ),
    );
    assert.ok(
      d.changes.every(
        (c) =>
          !(job.vault ? ["PT", "SY", "YT (wallet)", "YT (deposited)"] : ["SY", "YT (wallet)", "YT (deposited)"]).includes(c.symbol),
      ),
    );
    assert.match(
      d.minimum,
      job.vault ? /entire transaction reverts/ : /not an onchain minimum/,
    );
    assert.equal(
      d.changes.find((c) => c.symbol === "LP units").amount,
      "-" + job.amount,
    );
  }
  if (["lp-fees", "lp-reward"].includes(job.operation))
    assert.equal(d.changes.find((c) => c.symbol === "LP units")?.amount, "-1");
  if (job.operation === "lp-reward")
    assert.ok(
      d.changes.some(
        (c) => c.symbol.endsWith("reward") && BigInt(c.amount) > 0n,
      ),
    );
  const tx = VersionedTransaction.deserialize(
    Buffer.from(d.transaction, "base64"),
  );
  assert.ok(
    tx.signatures[0].every((b) => b === 0),
    "Wallet must remain unsigned",
  );
  if (job.operation === "withdraw" && job.vault) {
    assert.equal(tx.signatures.length, 1);
    assert.ok(tx.serialize().length <= 1232);
    const instructions = tx.message.compiledInstructions;
    assert.equal(
      instructions.filter(
        (ix) =>
          tx.message.staticAccountKeys[ix.programIdIndex]?.toBase58() ===
            "11111111111111111111111111111111" &&
          Buffer.from(ix.data).readUInt32LE(0) === 3,
      ).length,
      2,
      "Two isolated token accounts must be created",
    );
    assert.equal(
      instructions.filter(
        (ix) =>
          tx.message.staticAccountKeys[ix.programIdIndex]?.toBase58() ===
            "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" && ix.data[0] === 9,
      ).length,
      2,
      "Both isolated token accounts must close atomically",
    );
  }
  if (job.operation === "deposit") {
    assert.equal(tx.signatures.length, 2);
    assert.ok(
      tx.signatures[1].some((b) => b !== 0),
      "LP account must be partially signed",
    );
  }
  const rejected = await fetch(base + "/api/swap/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      authorization: d.authorization,
      signedTransaction: d.transaction,
    }),
  });
  assert.match((await rejected.json()).error, /signature missing|Quote expired/);
}
const r = await fetch(base + "/api/positions/order", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    vault,
    taker,
    slippageBps: 50,
    operation: "redeem",
    amount: "0.001",
  }),
});
assert.match((await r.json()).error, /maturity/);
console.log(
  "Active-vault redemption rejected. No funded transactions submitted.",
);

for (const [job, expected] of [
  [
    {
      operation: "lp-fees",
      position: balances.positions[0].address,
      taker: "27oxVYSykYQmMEZRNWUATqj6vsinLKHDzKDxzFJSVDqQ",
    },
    /does not belong/,
  ],
  [
    {
      operation: "lp-reward",
      position: balances.positions[0].address,
      rewardId: "farm:99",
    },
    /available LP reward/,
  ],
  [
    {
      operation: "lp-reward",
      vault: "Dy8bAHHbxkY87aZbSmycazWvui7kpLU6uAPkEkZA3fj5",
      taker: "2hTAW6XA7vjXPbHpsUeNGa8smVJPMj5JTc5wRHHZ4SQU",
      position: "C3rNLedU39zyHz83JYn8X5nz6MNmWCiR3SN9cYKaNyaW",
      rewardId: "sy:0",
    },
    /Reward claim simulation failed/,
  ],
]) {
  const r = await fetch(base + "/api/positions/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vault, taker, slippageBps: 50, ...job }),
  });
  const d = await r.json();
  assert.ok(!r.ok);
  assert.match(d.error, expected);
  assert.equal(d.transaction, undefined);
  console.log("Rejected safely:", d.error);
}
