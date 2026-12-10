import test from "node:test";
import assert from "node:assert/strict";
import {
  Keypair,
  TransactionMessage,
  VersionedTransaction,
  SystemProgram,
} from "@solana/web3.js";
import { seal, messageHash } from "../src/lib/protocols/jupiter";
import {
  validateSignedOrder,
  signatureBase58,
} from "../src/lib/transaction-auth";
process.env.ORDER_SIGNING_SECRET = "test-only-authorization-secret-at-least-32";
function fixture() {
  const wallet = Keypair.generate();
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: wallet.publicKey,
      recentBlockhash: Keypair.generate().publicKey.toBase58(),
      instructions: [
        SystemProgram.transfer({
          fromPubkey: wallet.publicKey,
          toPubkey: Keypair.generate().publicKey,
          lamports: 1,
        }),
      ],
    }).compileToV0Message(),
  );
  const data = {
    provider: "exponent",
    taker: wallet.publicKey.toBase58(),
    messageHash: messageHash(tx),
    requestId: "test",
    expiresAt: Date.now() + 30000,
  };
  return { wallet, tx, data };
}
test("relay accepts a matching cryptographic wallet signature", () => {
  const { wallet, tx, data } = fixture();
  tx.sign([wallet]);
  assert.equal(
    validateSignedOrder(
      seal(data),
      Buffer.from(tx.serialize()).toString("base64"),
    ).order.provider,
    "exponent",
  );
});
test("relay rejects unsigned, forged, expired and changed transactions", () => {
  const { wallet, tx, data } = fixture();
  const token = seal(data);
  const bytes = () => Buffer.from(tx.serialize()).toString("base64");
  assert.throws(() => validateSignedOrder(token, bytes()), /signature missing/);
  tx.sign([wallet]);
  tx.signatures[0][0] ^= 1;
  assert.throws(
    () => validateSignedOrder(token, bytes()),
    /Invalid wallet signature/,
  );
  tx.sign([wallet]);
  assert.throws(
    () => validateSignedOrder(seal({ ...data, expiresAt: 0 }), bytes()),
    /expired/,
  );
  tx.message.recentBlockhash = Keypair.generate().publicKey.toBase58();
  assert.throws(() => validateSignedOrder(token, bytes()), /differs/);
});
test("base58 receipt encoding preserves leading zeros", () => {
  assert.equal(signatureBase58(Uint8Array.of(0, 0, 1)), "112");
  assert.equal(signatureBase58(Uint8Array.of(58)), "21");
});
test("wallet signing preserves the new LP account partial signature", () => {
  const wallet = Keypair.generate();
  const position = Keypair.generate();
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: wallet.publicKey,
      recentBlockhash: Keypair.generate().publicKey.toBase58(),
      instructions: [
        SystemProgram.createAccount({
          fromPubkey: wallet.publicKey,
          newAccountPubkey: position.publicKey,
          lamports: 1,
          space: 0,
          programId: SystemProgram.programId,
        }),
      ],
    }).compileToV0Message(),
  );
  tx.sign([position]);
  const original = Buffer.from(tx.signatures[1]);
  const hash = messageHash(tx);
  const decoded = VersionedTransaction.deserialize(tx.serialize());
  decoded.sign([wallet]);
  assert.deepEqual(Buffer.from(decoded.signatures[1]), original);
  assert.equal(messageHash(decoded), hash);
  validateSignedOrder(
    seal({
      provider: "exponent",
      taker: wallet.publicKey.toBase58(),
      messageHash: hash,
      requestId: hash,
      expiresAt: Date.now() + 30000,
    }),
    Buffer.from(decoded.serialize()).toString("base64"),
  );
});
