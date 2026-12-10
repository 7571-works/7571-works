import { createPublicKey, verify } from "node:crypto";
import { VersionedTransaction } from "@solana/web3.js";
import { unseal, messageHash } from "./protocols/jupiter";

export function validateSignedOrder(
  authorization: string,
  signedTransaction: string,
) {
  const order = unseal(authorization);
  if (Date.now() >= order.expiresAt)
    throw Error("Quote expired. Request a new quote before signing.");
  const tx = VersionedTransaction.deserialize(
    Buffer.from(signedTransaction, "base64"),
  );
  if (messageHash(tx) !== order.messageHash)
    throw Error("Signed transaction differs from the reviewed order.");
  const idx = tx.message.staticAccountKeys
    .slice(0, tx.message.header.numRequiredSignatures)
    .findIndex((k) => k.toBase58() === order.taker);
  if (idx < 0 || !tx.signatures[idx]?.some((x) => x !== 0))
    throw Error("Wallet signature missing.");
  const publicKey = createPublicKey({
    key: Buffer.concat([
      Buffer.from("302a300506032b6570032100", "hex"),
      tx.message.staticAccountKeys[idx].toBuffer(),
    ]),
    format: "der",
    type: "spki",
  });
  if (!verify(null, tx.message.serialize(), publicKey, tx.signatures[idx]))
    throw Error("Invalid wallet signature.");
  return { order, tx };
}
export function signatureBase58(bytes: Uint8Array) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let value = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let encoded = "";
  while (value > 0n) {
    encoded = alphabet[Number(value % 58n)] + encoded;
    value /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    encoded = "1" + encoded;
  }
  return encoded;
}
