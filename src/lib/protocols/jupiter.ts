import { triggerSchema } from "@/lib/apy-trigger";
import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";
import { VersionedTransaction, PublicKey } from "@solana/web3.js";
import { serverConnection, MAINNET_GENESIS, TOKENS } from "@/lib/solana";
import { getSwapTokens } from "@/lib/swap-tokens";
import { getMint } from "@solana/spl-token";
export const JUPITER_BASE = "https://api.jup.ag/swap/v2";
export async function indicativeQuote(
  inputMint: string,
  outputMint: string,
  amount: string,
) {
  const enabled = await getSwapTokens();
  if (
    inputMint === outputMint ||
    ![inputMint, outputMint].every((m) => enabled.some((t) => t.mint === m)) ||
    !/^\d{1,20}$/.test(amount) ||
    BigInt(amount) <= 0n ||
    BigInt(amount) > 18446744073709551615n
  )
    throw Error("Invalid quote parameters.");
  const r = await fetch(
    JUPITER_BASE +
      "/order?" +
      new URLSearchParams({ inputMint, outputMint, amount }),
    {
      headers: process.env.JUPITER_API_KEY
        ? { "x-api-key": process.env.JUPITER_API_KEY }
        : {},
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!r.ok) throw Error(`Jupiter quotes unavailable (HTTP ${r.status}).`);
  const data = await r.json();
  if (
    data.inputMint !== inputMint ||
    data.outputMint !== outputMint ||
    data.inAmount !== amount ||
    !/^\d+$/.test(data.outAmount)
  )
    throw Error("Quote response mismatch.");
  return {
    inAmount: data.inAmount,
    outAmount: data.outAmount,
    minOutAmount: data.otherAmountThreshold,
    router: data.router,
    feeBps: data.feeBps,
    priceImpactPct: data.priceImpactPct,
    executionConfigured: !!process.env.ORDER_SIGNING_SECRET,
    fetchedAt: new Date().toISOString(),
  };
}
export const orderInput = z
  .object({
    inputMint: z.string(),
    outputMint: z.string(),
    amount: z.string().regex(/^[1-9]\d{0,19}$/),
    taker: z.string(),
    slippageBps: z.number().int().min(1).max(300),
  })
  .refine((x) => x.inputMint !== x.outputMint, "Select different tokens");
function key() {
  const secret = process.env.ORDER_SIGNING_SECRET;
  if (!secret || secret.length < 32)
    throw Error("Transaction authorization is not configured.");
  return secret;
}
export async function jupiter(path: string, init: RequestInit = {}) {
  const r = await fetch(JUPITER_BASE + path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(process.env.JUPITER_API_KEY
        ? { "x-api-key": process.env.JUPITER_API_KEY }
        : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok)
    throw Error(
      `Jupiter returned HTTP ${r.status}. ${r.status === 429 ? "Rate limit reached. Please wait." : "Request unavailable."}`,
    );
  return r.json();
}
export function seal(data: object) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return (
    payload +
    "." +
    createHmac("sha256", key()).update(payload).digest("base64url")
  );
}
export function unseal(token: string) {
  const [payload, signature] = token.split(".");
  const expected = createHmac("sha256", key())
    .update(payload || "")
    .digest();
  const actual = Buffer.from(signature || "", "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw Error("Invalid order authorization.");
  return z
    .object({
      trigger: triggerSchema.optional(),
      requestId: z.string(),
      messageHash: z.string(),
      expiresAt: z.number(),
      taker: z.string(),
      provider: z.enum(["jupiter", "exponent"]).default("jupiter"),
    })
    .parse(JSON.parse(Buffer.from(payload, "base64url").toString()));
}
export const messageHash = (tx: VersionedTransaction) =>
  createHash("sha256").update(tx.message.serialize()).digest("hex");
export async function prepareOrder(raw: unknown) {
  key();
  const input = orderInput.parse(raw);
  new PublicKey(input.taker);
  if (BigInt(input.amount) > 18446744073709551615n)
    throw Error("Amount too large.");
  const enabled = await getSwapTokens();
  for (const mint of [input.inputMint, input.outputMint])
    if (!enabled.some((t) => t.mint === mint))
      throw Error("Token is not enabled for direct swaps.");
  const c = serverConnection();
  if ((await c.getGenesisHash()) !== MAINNET_GENESIS)
    throw Error("RPC network mismatch.");
  await Promise.all(
    [input.inputMint, input.outputMint].map(async (mint) => {
      const onchain = await getMint(c, new PublicKey(mint));
      if (onchain.decimals !== enabled.find((t) => t.mint === mint)?.decimals)
        throw Error("Token decimals changed. Refresh token metadata.");
    }),
  );
  const data = await jupiter(
    "/order?" +
      new URLSearchParams({ ...input, slippageBps: String(input.slippageBps) }),
  );
  if (!data.transaction || !data.requestId)
    throw Error(data.errorMessage || "No executable route for this amount.");
  if (
    data.inputMint !== input.inputMint ||
    data.outputMint !== input.outputMint ||
    data.inAmount !== input.amount
  )
    throw Error("Quote does not match the requested swap.");
  if (
    !Number.isFinite(data.slippageBps) ||
    data.slippageBps > input.slippageBps
  )
    throw Error("Route exceeds the requested slippage limit.");
  const tx = VersionedTransaction.deserialize(
    Buffer.from(data.transaction, "base64"),
  );
  if (
    !tx.message.staticAccountKeys
      .slice(0, tx.message.header.numRequiredSignatures)
      .some((k) => k.toBase58() === input.taker)
  )
    throw Error("Wallet is not a required signer.");
  const simulation = await c.simulateTransaction(tx, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
  });
  if (simulation.value.err)
    throw Error(
      "Transaction simulation failed. Check token balance and SOL for fees.",
    );
  const expiresAt = Date.now() + 30000;
  return {
    ...data,
    minOutAmount: data.otherAmountThreshold,
    expiresAt,
    simulation: "passed",
    authorization: seal({
      requestId: data.requestId,
      messageHash: messageHash(tx),
      expiresAt,
      taker: input.taker,
      provider: "jupiter",
    }),
  };
}
