import { z } from "zod";
import { MarketThree, Router, LOCAL_ENV } from "@exponent-labs/exponent-sdk";
import { deserializeYieldTokenPositionAccount } from "@exponent-labs/exponent-sdk/client/core";
import {
  PublicKey,
  ComputeBudgetProgram,
  TransactionMessage,
  VersionedTransaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  getMint,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { serverConnection, MAINNET_GENESIS } from "@/lib/solana";
import { getMarkets, exponentFetch } from "./exponent";
import { messageHash, seal } from "./jupiter";
import { toRaw } from "@/lib/analytics";
import { getSwapQuote, QuoteDirection } from "@exponent-labs/market-three-math";
import { isRoundingOnlyRemainder } from "@/lib/quote-rounding";

import { triggerSchema } from "@/lib/apy-trigger";
import { assertApyTrigger } from "./apy-trigger";

export const yieldInput = z.object({
  vault: z.string().min(32).max(44),
  kind: z.enum(["PT", "YT"]),
  side: z.enum(["Buy", "Sell"]),
  amount: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .max(40),
  slippageBps: z.number().int().min(1).max(300),
  taker: z.string().optional(),
  trigger: triggerSchema.optional(),
});
type YieldInput = z.infer<typeof yieldInput>;
const cache = new Map<
  string,
  { expires: number; value: ReturnType<typeof loadMarket> }
>();
async function loadMarket(vault: string) {
  const meta = (await getMarkets()).markets.find(
    (m) => m.vaultAddress === vault,
  );
  if (!meta || meta.maturityDateUnixTs * 1000 <= Date.now())
    throw Error("This market is unknown or matured. Trading is unavailable.");
  const rows = z
    .array(
      z.object({
        address: z.string(),
        vault_address: z.string(),
        is_active: z.boolean(),
      }),
    )
    .parse(
      await exponentFetch(
        "/clmm?vault_address=" + encodeURIComponent(vault),
        15,
      ),
    );
  const row = rows.find((r) => r.vault_address === vault && r.is_active);
  if (!row)
    throw Error(
      "No active Exponent CLMM for this vault. Orderbook-only markets are not supported yet.",
    );
  const c = serverConnection();
  if ((await c.getGenesisHash()) !== MAINNET_GENESIS)
    throw Error("RPC network mismatch.");
  const market = await MarketThree.load(
    LOCAL_ENV,
    c,
    new PublicKey(row.address),
  );
  if (
    !market.vault.selfAddress.equals(new PublicKey(vault)) ||
    market.mintPt.toBase58() !== meta.ptMint ||
    market.mintYt.toBase58() !== meta.ytMint ||
    market.mintSy.toBase58() !== meta.syMint
  )
    throw Error("Onchain market identity mismatch.");
  // Generic SY wraps the yield-bearing token, while its exchange rate is in quote units.
  // Other wrappers are enabled only when the settlement and quoted asset match.
  const generic = market.flavor.flavor === "generic";
  const baseMint = market.flavor.mintBase.toBase58();
  if (!generic && baseMint !== meta.quoteAsset.mint)
    throw Error("This vault's settlement conversion is not supported.");
  if (!market.flavor.baseTokenProgram.equals(TOKEN_PROGRAM_ID))
    throw Error(
      "Transfer-fee and Token-2022 settlement assets are not supported for yield trades.",
    );
  const [base, pt, yt, sy, router] = await Promise.all([
    getMint(c, market.flavor.mintBase),
    getMint(c, market.mintPt),
    getMint(c, market.mintYt),
    getMint(c, market.mintSy),
    Router.load(c, {
      env: LOCAL_ENV,
      vault: market.vault,
      clmmParams: [{ marketThreeAddress: market.selfAddress }],
    }),
  ]);
  if (
    base.decimals !== sy.decimals ||
    pt.decimals !== yt.decimals ||
    pt.decimals !== sy.decimals
  )
    throw Error("Mixed-decimal vault conversion is not enabled.");
  const baseSymbol =
    baseMint === meta.underlyingAsset.mint
      ? meta.underlyingAsset.ticker
      : baseMint === meta.quoteAsset.mint
        ? meta.quoteAsset.ticker
        : baseMint.slice(0, 6) + "…";
  return {
    market,
    meta,
    router,
    generic,
    baseMint,
    baseSymbol,
    decimals: base.decimals,
    c,
  };
}
async function loaded(vault: string) {
  const old = cache.get(vault);
  if (old && old.expires > Date.now()) return old.value;
  if (cache.size > 24) cache.clear();
  const value = loadMarket(vault);
  cache.set(vault, { expires: Infinity, value });
  try {
    const result = await value;
    cache.set(vault, { expires: Date.now() + 10000, value });
    return result;
  } catch (e) {
    cache.delete(vault);
    throw e;
  }
}
export async function zapSettlement(vault: string) {
  const { baseMint, baseSymbol, decimals } = await loaded(vault);
  return { mint: baseMint, symbol: baseSymbol, decimals };
}
export function minimumOut(amount: bigint, bps: number) {
  if (amount <= 0n || !Number.isInteger(bps) || bps < 1 || bps > 300)
    throw Error("Invalid trade bounds.");
  const min = (amount * BigInt(10000 - bps)) / 10000n;
  if (min <= 0n) throw Error("Amount is too small after slippage.");
  return min;
}
export async function yieldQuote(raw: unknown, executable = false) {
  const input = yieldInput.parse(raw);
  if (input.trigger) {
    if (input.trigger.vault !== input.vault || input.kind !== "PT")
      throw Error("Trigger market or token mismatch.");
    await assertApyTrigger(input.trigger);
  }
  const { market, meta, router, generic, baseMint, baseSymbol, decimals, c } =
    await loaded(input.vault);
  const amount = toRaw(input.amount, decimals);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw Error("Trade exceeds the SDK's exact numeric range.");
  const buy = input.side === "Buy";
  const rate = market.currentSyExchangeRate;
  if (!Number.isFinite(rate) || rate <= 0 || market.secondsRemaining <= 0)
    throw Error("Market rate unavailable or market matured.");
  const quoteInput = Number(amount) * (generic && buy ? rate : 1);
  if (quoteInput > Number.MAX_SAFE_INTEGER)
    throw Error("Trade exceeds the quote engine range.");
  const direction = buy
    ? input.kind === "PT"
      ? 1
      : 0
    : input.kind === "PT"
      ? 3
      : 2;
  let q = router.getQuote({
    direction,
    inAmount: quoteInput,
    syExchangeRate: rate,
  });
  if (!q && buy && input.kind === "PT") {
    // SDK 0.9.32 rejects >1 raw unit of rounding dust as a partial fill.
    // Use the same audited math and the already verified pool, with a bounded
    // dust tolerance. The executable path still enforces minOut and simulation.
    const requestedSy = quoteInput / rate;
    const dustQuote = getSwapQuote(
      {
        financials: market.state.financials,
        configurationOptions: market.state.configurationOptions,
        ticks: market.state.ticks,
        currentSyExchangeRate: rate,
        pyIndex: Math.max(rate, market.vault.state.allTimeHighSyExchangeRate),
      },
      requestedSy,
      QuoteDirection.SyToPt,
    );
    if (
      isRoundingOnlyRemainder(requestedSy, dustQuote.amountIn) &&
      dustQuote.amountOut > 0
    )
      q = {
        outAmount: dustQuote.amountOut,
        feesInOutToken: dustQuote.lpFee + dustQuote.protocolFee,
        source: "CLMM" as NonNullable<typeof q>["source"],
        sourceAddress: market.selfAddress,
      };
  }
  const expected = q
    ? Math.floor(q.outAmount / (generic && !buy ? rate : 1))
    : 0;
  if (!Number.isSafeInteger(expected) || expected <= 0)
    throw Error("No full-fill CLMM route for this amount. Reduce the size.");
  const min = minimumOut(BigInt(expected), input.slippageBps);
  const quote = {
    provider: "exponent",
    router: "Exponent CLMM",
    market: market.selfAddress.toBase58(),
    vault: input.vault,
    kind: input.kind,
    side: input.side,
    inAmount: amount.toString(),
    outAmount: String(expected),
    minOutAmount: min.toString(),
    inputMint: buy ? baseMint : input.kind === "PT" ? meta.ptMint : meta.ytMint,
    outputMint: buy
      ? input.kind === "PT"
        ? meta.ptMint
        : meta.ytMint
      : baseMint,
    inputSymbol: buy ? baseSymbol : input.kind,
    outputSymbol: buy ? input.kind : baseSymbol,
    decimals,
    slippageBps: input.slippageBps,
    impliedApyAfterTrade: q?.impliedApyAfterTrade,
    fetchedAt: new Date().toISOString(),
    ytCustody: "deposited",
    quoteCurrency: meta.quoteAsset.ticker,
    quoteValueLimit: generic
      ? String(buy ? Math.floor(quoteInput) : Math.ceil(Number(min) * rate))
      : null,
    settlementNote: generic
      ? "The protocol enforces limits in quote-value units. The underlying-token debit or receipt can vary with the vault exchange rate until execution."
      : null,
  };
  if (!executable) return quote;
  if (!input.taker)
    throw Error("Connect a wallet before requesting an executable trade.");
  const owner = new PublicKey(input.taker);
  if (!PublicKey.isOnCurve(owner.toBytes()))
    throw Error("A signing wallet is required.");
  let built: {
    ixs: TransactionInstruction[];
    setupIxs: TransactionInstruction[];
  };
  // Wrapper limits use quote-value units, not the generic flavor's underlying-token units.
  const budget = BigInt(Math.floor(quoteInput));
  const wrapperMin =
    generic && !buy ? BigInt(Math.ceil(Number(min) * rate)) : min;
  if (buy && input.kind === "PT")
    built = await market.ixWrapperBuyPt({
      owner,
      baseIn: budget,
      minPtOut: min,
    });
  else if (buy)
    built = await market.ixWrapperBuyYt({
      owner,
      maxBaseIn: budget,
      ytOut: min,
    });
  else if (input.kind === "PT")
    built = await market.ixWrapperSellPt({
      owner,
      amount,
      minBaseOut: wrapperMin,
    });
  else
    built = await market.ixWrapperSellYt({
      owner,
      amount,
      minBaseOut: wrapperMin,
    });
  const altKeys = [market.addressLookupTable, market.vault.addressLookupTable];
  const tables = await Promise.all(
    [...new Map(altKeys.map((k) => [k.toBase58(), k])).values()].map(
      async (k) => (await c.getAddressLookupTable(k)).value,
    ),
  );
  if (tables.some((t) => !t))
    throw Error("Required address lookup table unavailable.");
  const block = await c.getLatestBlockhash("confirmed");
  const instructions = [
    ComputeBudgetProgram.requestHeapFrame({ bytes: 262144 }),
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1000 }),
    ...built.setupIxs,
    ...built.ixs,
  ];
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: owner,
      recentBlockhash: block.blockhash,
      instructions,
    }).compileToV0Message(tables.filter((t) => t !== null)),
  );
  const bytes = tx.serialize();
  if (bytes.length > 1232)
    throw Error("This vault's transaction exceeds Solana's packet limit.");
  if (
    tx.message.header.numRequiredSignatures !== 1 ||
    !tx.message.staticAccountKeys[0].equals(owner)
  )
    throw Error("Unexpected transaction signer.");
  const position = market.corePda.yieldPosition({
    vault: market.vault.selfAddress,
    owner,
  });
  const inputAccount =
    !buy && input.kind === "YT"
      ? position
      : getAssociatedTokenAddressSync(new PublicKey(quote.inputMint), owner);
  const outputAccount =
    buy && input.kind === "YT"
      ? position
      : getAssociatedTokenAddressSync(new PublicKey(quote.outputMint), owner);
  const [beforeInput, beforeOutput] = await c.getMultipleAccountsInfo([
    inputAccount,
    outputAccount,
  ]);
  const simulation = await c.simulateTransaction(tx, {
    sigVerify: false,
    commitment: "confirmed",
    accounts: {
      encoding: "base64",
      addresses: [inputAccount.toBase58(), outputAccount.toBase58()],
    },
  });
  if (simulation.value.err) {
    console.warn(
      "Exponent simulation rejected",
      simulation.value.err,
      simulation.value.logs?.slice(-12),
    );
    throw Error(
      "Yield trade simulation failed: " +
        JSON.stringify(simulation.value.err) +
        ". Check settlement-token balance, deposited YT and SOL for rent/fees.",
    );
  }
  const tokenAmount = (data: Buffer | undefined | null) =>
    data && data.length >= 72 ? data.readBigUInt64LE(64) : 0n;
  const positionAmount = (data: Buffer | undefined | null) =>
    data ? deserializeYieldTokenPositionAccount(data).ytBalance : 0n;
  const after = simulation.value.accounts;
  const inputBalance =
    !buy && input.kind === "YT" ? positionAmount : tokenAmount;
  const outputBalance =
    buy && input.kind === "YT" ? positionAmount : tokenAmount;
  const spent =
    inputBalance(beforeInput?.data) -
    inputBalance(after?.[0] ? Buffer.from(after[0].data[0], "base64") : null);
  const received =
    outputBalance(after?.[1] ? Buffer.from(after[1].data[0], "base64") : null) -
    outputBalance(beforeOutput?.data);
  if (spent <= 0n || spent > amount)
    throw Error(
      "Simulated token debit does not match the reviewed input budget.",
    );
  if (received < min)
    throw Error("Simulated received amount is below the reviewed minimum.");
  if (input.trigger) await assertApyTrigger(input.trigger);
  const expiresAt = Math.min(
    Date.now() + 30000,
    input.trigger?.expiresAt ?? Infinity,
  );
  return {
    ...quote,
    outAmount: received.toString(),
    simulatedInAmount: spent.toString(),
    transaction: Buffer.from(bytes).toString("base64"),
    requestId: messageHash(tx),
    expiresAt,
    simulation: "passed",
    unitsConsumed: simulation.value.unitsConsumed,
    lastValidBlockHeight: block.lastValidBlockHeight,
    authorization: seal({
      provider: "exponent",
      trigger: input.trigger,
      requestId: messageHash(tx),
      messageHash: messageHash(tx),
      taker: input.taker,
      expiresAt,
    }),
  };
}
