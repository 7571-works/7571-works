import { z } from "zod";
import { randomBytes } from "node:crypto";
import {
  Vault,
  MarketThree,
  YtPosition,
  LOCAL_ENV,
} from "@exponent-labs/exponent-sdk";
import {
  deserializeYieldTokenPositionAccount,
  EXPONENTCORE_PROGRAM_ID,
} from "@exponent-labs/exponent-sdk/client/core";
import {
  deserializeLpPositionAccount,
  EXPONENTCLMM_PROGRAM_ID,
  createMarketCollectEmissionInstruction,
} from "@exponent-labs/exponent-sdk/client/clmm";
import {
  PublicKey,
  Keypair,
  ComputeBudgetProgram,
  TransactionMessage,
  VersionedTransaction,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  getMint,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  ACCOUNT_SIZE,
  createInitializeAccount3Instruction,
  createCloseAccountInstruction,
} from "@solana/spl-token";
import { serverConnection, MAINNET_GENESIS, TOKENS } from "@/lib/solana";
import { toRaw, fromRaw } from "@/lib/analytics";
import { getMarkets, exponentFetch } from "./exponent";
import { messageHash, seal } from "./jupiter";
import { minimumOut } from "./exponent-trading";
import { alignLiquidityRange } from "@/lib/liquidity-range";

export const positionInput = z.object({
  vault: z.string().min(32).max(44),
  taker: z.string().min(32).max(44),
  operation: z.enum([
    "deposit",
    "withdraw",
    "split",
    "merge",
    "redeem",
    "claim",
    "lp-fees",
    "lp-reward",
  ]),
  amount: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .max(40)
    .optional(),
  slippageBps: z.number().int().min(1).max(300),
  position: z.string().min(32).max(44).optional(),
  lowerApy: z.number().finite().min(0).max(10).optional(),
  upperApy: z.number().finite().positive().max(10).optional(),
  claimKind: z.enum(["interest", "emission"]).default("interest"),
  emissionIndex: z.number().int().min(0).max(15).optional(),
  withdrawOutput: z.enum(["tokens", "underlying"]).default("tokens"),
  rewardId: z
    .string()
    .regex(/^(farm|sy):\d+$/)
    .max(20)
    .optional(),
});
const tokenBalance = (data?: Buffer | null) =>
  data && data.length >= 72 ? data.readBigUInt64LE(64) : 0n;
const ytBalance = (data?: Buffer | null) =>
  data ? deserializeYieldTokenPositionAccount(data).ytBalance : 0n;
const lpBalance = (data?: Buffer | null) =>
  data?.length ? deserializeLpPositionAccount(data).lpBalance : 0n;

async function context(address: string, lpOnly = false) {
  const c = serverConnection();
  if ((await c.getGenesisHash()) !== MAINNET_GENESIS)
    throw Error("RPC network mismatch.");
  const key = new PublicKey(address);
  const info = await c.getAccountInfo(key);
  if (!info?.owner.equals(EXPONENTCORE_PROGRAM_ID))
    throw Error("Not an Exponent vault.");
  const vault = await Vault.load(LOCAL_ENV, c, key);
  if (!lpOnly && !vault.flavor.baseTokenProgram.equals(TOKEN_PROGRAM_ID))
    throw Error(
      "Token-2022 settlement is not supported for position management.",
    );
  const mints = [
    vault.flavor.mintBase,
    vault.mintPt,
    vault.mintYt,
    vault.mintSy,
  ];
  const mintInfo = await Promise.all(
    mints.map((m, i) =>
      getMint(
        c,
        m,
        undefined,
        i === 0 ? vault.flavor.baseTokenProgram : TOKEN_PROGRAM_ID,
      ),
    ),
  );
  const decimals = mintInfo[0].decimals;
  if (mintInfo.some((m) => m.decimals !== decimals))
    throw Error("Mixed-decimal vault conversion is not supported.");
  const markets = (await getMarkets()).markets;
  const meta = markets.find((m) => m.vaultAddress === address);
  if (
    meta &&
    (meta.ptMint !== vault.mintPt.toBase58() ||
      meta.syMint !== vault.mintSy.toBase58() ||
      meta.ytMint !== vault.mintYt.toBase58())
  )
    throw Error("Vault identity mismatch.");
  const base = vault.flavor.mintBase.toBase58();
  const baseSymbol =
    markets
      .flatMap((m) => [m.underlyingAsset, m.quoteAsset])
      .find((a) => a.mint === base)?.ticker || base.slice(0, 6) + "…";
  const generic = vault.flavor.flavor === "generic";
  if (!lpOnly && !generic && (!meta || base !== meta.quoteAsset.mint))
    throw Error("Unsupported settlement conversion.");
  const rate = vault.currentSyExchangeRate;
  if (!Number.isFinite(rate) || rate <= 0)
    throw Error("Vault exchange rate unavailable.");
  return {
    c,
    vault,
    decimals,
    baseSymbol,
    generic,
    rate,
    matured: vault.expirationTimestamp * 1000 <= Date.now(),
  };
}
type Context = Awaited<ReturnType<typeof context>>;
async function lpRewards(ctx: Context, market: MarketThree) {
  const candidates = [
    ...market.state.lpFarm.farmEmissions.map((e, index) => ({
      id: `farm:${index}`,
      mint: e.mint,
      kind: "Farm",
    })),
    ...market.emissions.map((e, index) => ({
      id: `sy:${index}`,
      mint: e.mint,
      kind: "Underlying",
    })),
  ];
  return Promise.all(
    candidates.map(async (reward) => {
      const info = await ctx.c.getAccountInfo(reward.mint);
      if (
        !info ||
        ![TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].some((p) =>
          p.equals(info.owner),
        )
      )
        throw Error("Invalid LP reward mint.");
      const mint = await getMint(ctx.c, reward.mint, undefined, info.owner);
      return {
        id: reward.id,
        mint: reward.mint.toBase58(),
        symbol:
          TOKENS.find((t) => t.mint === reward.mint.toBase58())?.symbol ||
          reward.mint.toBase58().slice(0, 6) + "…",
        kind: reward.kind,
        decimals: mint.decimals,
        tokenProgram: info.owner.toBase58(),
      };
    }),
  );
}
async function clmm(ctx: Context) {
  const rows = z
    .array(z.object({ address: z.string(), vault_address: z.string() }))
    .parse(
      await exponentFetch("/clmm?vault_address=" + ctx.vault.selfAddress, 15),
    );
  const row = rows.find(
    (r) => r.vault_address === ctx.vault.selfAddress.toBase58(),
  );
  if (!row) throw Error("This vault has no supported CLMM liquidity pool.");
  const key = new PublicKey(row.address);
  const info = await ctx.c.getAccountInfo(key);
  if (!info?.owner.equals(EXPONENTCLMM_PROGRAM_ID))
    throw Error("Invalid liquidity market.");
  const market = await MarketThree.load(LOCAL_ENV, ctx.c, key, ctx.vault);
  if (
    !market.mintPt.equals(ctx.vault.mintPt) ||
    !market.mintSy.equals(ctx.vault.mintSy)
  )
    throw Error("Liquidity market identity mismatch.");
  return market;
}
async function ownedLp(
  ctx: Context,
  owner: PublicKey,
  market: PublicKey,
  address: PublicKey,
) {
  const info = await ctx.c.getAccountInfo(address);
  if (!info?.owner.equals(EXPONENTCLMM_PROGRAM_ID))
    throw Error("LP position not found.");
  const p = deserializeLpPositionAccount(info.data);
  if (!p.owner.equals(owner) || !p.market.equals(market))
    throw Error("LP position does not belong to this wallet and market.");
  return p;
}
export async function positionBalances(
  vaultAddress: string,
  ownerAddress: string,
) {
  const ctx = await context(vaultAddress, true);
  const { vault, c } = ctx;
  const owner = new PublicKey(ownerAddress);
  const yieldKey = vault.pda.yieldPosition({ vault: vault.selfAddress, owner });
  const balances = await c.getMultipleAccountsInfo([
    ata(vault.mintPt, owner),
    ata(vault.mintYt, owner),
    yieldKey,
  ]);
  const positions: {
    address: string;
    balance: string;
    lowerApy: number;
    upperApy: number;
  }[] = [];
  let positionsError: string | null = null;
  let rewards: Awaited<ReturnType<typeof lpRewards>> = [];
  try {
    const rows = z
      .array(
        z.object({
          position_address: z.string(),
          market_address: z.string(),
          lower_tick: z.number(),
          upper_tick: z.number(),
        }),
      )
      .parse(await exponentFetch(`/balances/user/clmm-lp/${owner}`, 0));
    if (rows.length) {
      const market = await clmm(ctx);
      for (const row of rows
        .filter((r) => r.market_address === market.selfAddress.toBase58())
        .slice(0, 50)) {
        const p = await ownedLp(
          ctx,
          owner,
          market.selfAddress,
          new PublicKey(row.position_address),
        );
        positions.push({
          address: row.position_address,
          balance: p.lpBalance.toString(),
          lowerApy: row.lower_tick / 1e6,
          upperApy: row.upper_tick / 1e6,
        });
      }
      rewards = await lpRewards(ctx, market);
    }
  } catch {
    positionsError = "LP discovery unavailable. Retry to refresh positions.";
  }
  const emissions = await Promise.all(
    vault.syEmissions.map(async (e, index) => ({
      index,
      mint: e.mint.toBase58(),
      symbol: e.mint.toBase58().slice(0, 6) + "…",
      decimals: (await getMint(c, e.mint, undefined, e.tokenProgramAddress))
        .decimals,
    })),
  );
  return {
    baseSymbol: ctx.baseSymbol,
    decimals: ctx.decimals,
    matured: ctx.matured,
    positions,
    positionsError,
    emissions,
    lpRewards: rewards,
    ptBalance: tokenBalance(balances[0]?.data).toString(),
    ytBalance: tokenBalance(balances[1]?.data).toString(),
    depositedYtBalance: ytBalance(balances[2]?.data).toString(),
  };
}

export async function positionOrder(raw: unknown) {
  const input = positionInput.parse(raw);
  const ctx = await context(
    input.vault,
    input.operation === "lp-fees" || input.operation === "lp-reward",
  );
  const { c, vault, decimals, baseSymbol, generic, rate, matured } = ctx;
  const owner = new PublicKey(input.taker);
  if (!PublicKey.isOnCurve(owner.toBytes()))
    throw Error("A signing wallet is required.");
  const op = input.operation;
  const isLpClaim = op === "lp-fees" || op === "lp-reward";
  const isClaim = op === "claim" || isLpClaim;
  if ((op === "deposit" || op === "split" || op === "merge") && matured)
    throw Error("Vault matured. Redeem PT or withdraw liquidity instead.");
  if (op === "redeem" && !matured)
    throw Error(
      "PT redemption opens at maturity. Merge matching PT and YT before then.",
    );
  const amount = isClaim
    ? 0n
    : op === "withdraw"
      ? BigInt(z.string().regex(/^\d+$/).parse(input.amount))
      : toRaw(input.amount || "0", decimals);
  if (!isClaim && (amount <= 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)))
    throw Error(
      "Amount must be positive and within the SDK's exact numeric range.",
    );
  const budgetNumber = Number(amount) * (generic ? rate : 1);
  if (!Number.isSafeInteger(Math.floor(budgetNumber)))
    throw Error("Amount exceeds exact conversion range.");
  const budget = BigInt(Math.floor(budgetNumber));
  const yieldKey = vault.pda.yieldPosition({ vault: vault.selfAddress, owner });
  const monitors = [
    {
      key: ata(
        vault.flavor.mintBase,
        owner,
        false,
        vault.flavor.baseTokenProgram,
      ),
      symbol: baseSymbol,
      decimals,
      read: tokenBalance,
    },
    {
      key: ata(vault.mintPt, owner),
      symbol: "PT",
      decimals,
      read: tokenBalance,
    },
    {
      key: ata(vault.mintYt, owner),
      symbol: "YT (wallet)",
      decimals,
      read: tokenBalance,
    },
    {
      key: ata(vault.mintSy, owner),
      symbol: "SY",
      decimals,
      read: tokenBalance,
    },
    { key: yieldKey, symbol: "YT (deposited)", decimals, read: ytBalance },
  ];
  let setupIxs: TransactionInstruction[] = [];
  let ixs: TransactionInstruction[] = [];
  let signers: Keypair[] = [];
  const altKeys = [vault.addressLookupTable];
  let minimum: string | undefined;
  let note =
    "Settlement uses the protocol exchange rate at execution; this conversion has no AMM minimum-output instruction. Review simulated changes. SOL pays network fees and account rent.";
  let rebuild: ((changes: bigint[]) => Promise<void>) | undefined;
  let finalize: ((changes: bigint[]) => Promise<void>) | undefined;
  let underlyingFloor = 0n;
  let rewardRefresh = false;
  let rewardMonitor = -1;
  if (op === "deposit" || op === "withdraw" || isLpClaim) {
    const market = await clmm(ctx);
    altKeys.push(market.addressLookupTable);
    if (isLpClaim) {
      if (!input.position) throw Error("Select a liquidity position.");
      const key = new PublicKey(input.position);
      const lp = await ownedLp(ctx, owner, market.selfAddress, key);
      monitors.push({ key, symbol: "LP units", decimals: 0, read: lpBalance });
      if (op === "lp-fees") {
        if (lp.lpBalance < 1n)
          throw Error(
            "This position has no liquidity available for fee collection.",
          );
        ({ setupIxs, ixs } = market.ixWithdrawLiquidity({
          withdrawer: owner,
          lpIn: 1n,
          lpPosition: key,
          minPtOut: 0n,
          minSyOut: 0n,
        }));
        note =
          "Collects accrued trading fees as PT and SY by releasing exactly 1 raw LP unit. The deployed pool does not support zero-liquidity fee collection. Any principal returned with that unit is included in the displayed receipt. SOL pays network fees and account rent.";
      } else {
        const reward = (await lpRewards(ctx, market)).find(
          (r) => r.id === input.rewardId,
        );
        if (!reward) throw Error("Select an available LP reward.");
        const mint = new PublicKey(reward.mint),
          program = new PublicKey(reward.tokenProgram);
        const dst = ata(mint, owner, false, program);
        if (!monitors.some((m) => m.key.equals(dst)))
          monitors.push({
            key: dst,
            symbol: reward.symbol + " reward",
            decimals: reward.decimals,
            read: tokenBalance,
          });
        rewardMonitor = monitors.findIndex((m) => m.key.equals(dst));
        const index = Number(reward.id.split(":")[1]);
        if (reward.id.startsWith("farm:")) {
          ({ setupIxs, ixs } = market.claimFarmEmission({
            owner,
            farmMint: mint,
            farmTokenProgram: program,
            lpPosition: key,
          }));
          if (lp.lpBalance > 0n) {
            const refresh = market.ixWithdrawLiquidity({
              withdrawer: owner,
              lpIn: 1n,
              lpPosition: key,
              minPtOut: 0n,
              minSyOut: 0n,
            });
            setupIxs.unshift(...refresh.setupIxs);
            ixs.unshift(...refresh.ixs);
            rewardRefresh = true;
          }
        } else {
          const escrow = market.marketEmissions.trackers[index]?.tokenEscrow;
          if (!escrow) throw Error("Reward escrow unavailable.");
          const collect = createMarketCollectEmissionInstruction(
            {
              owner,
              market: market.selfAddress,
              ticks: market.ticksKey,
              lpPosition: key,
              tokenEmissionEscrow: escrow,
              tokenEmissionDst: dst,
              tokenProgram: program,
              addressLookupTable: market.addressLookupTable,
              syProgram: market.syProgram,
              eventAuthority: market.eventAuthority,
              program: EXPONENTCLMM_PROGRAM_ID,
            },
            { emissionIndex: index },
          );
          collect.keys.push(...market.cpiSyAccounts.claimEmission[index]);
          setupIxs = [createAta(owner, dst, owner, mint, program)];
          ixs = [collect];
        }
        ixs = [
          ...(await vault.flavor.preIxs({ signer: owner })),
          ...ixs,
          ...(await vault.flavor.postIxs({ signer: owner })),
        ];
        note = rewardRefresh
          ? "Refreshes and claims the selected farm reward by releasing exactly 1 raw LP unit. Trading fees and any principal from that unit are also received. SOL pays network fees and account rent."
          : "Claims the selected staged LP reward without removing liquidity. SOL pays network fees and account rent.";
      }
    } else if (op === "deposit") {
      if (
        input.lowerApy == null ||
        input.upperApy == null ||
        input.lowerApy >= input.upperApy
      )
        throw Error("Choose an increasing APY range.");
      const { lowerTick, upperTick } = alignLiquidityRange(
        input.lowerApy,
        input.upperApy,
        market.state.configurationOptions.tickSpace,
      );
      const lp = Keypair.generate();
      monitors.push({
        key: lp.publicKey,
        symbol: "LP units",
        decimals: 0,
        read: lpBalance,
      });
      const build = async (minLpOut: bigint) => {
        const built = await market.ixWrapperProvideLiquidity({
          depositor: owner,
          amountBase: budget,
          minLpOut,
          // SDK 0.9.32 multiplies helper arguments by 1e4; deployed keys use 1e6.
          // Pass aligned raw keys through its conversion without modifying the SDK.
          lowerTickApy: lowerTick / 1e4,
          upperTickApy: upperTick / 1e4,
          lpPosition: lp.publicKey,
          lpPositionRequireSigner: true,
        });
        ({ setupIxs, ixs } = built);
        signers = [lp];
      };
      await build(1n);
      rebuild = async (changes) => {
        const min = minimumOut(changes[5], input.slippageBps);
        minimum = `${min} LP units; aligned APY range ${lowerTick / 1e4}%–${upperTick / 1e4}%`;
        await build(min);
      };
      note =
        "Creates a concentrated LP position and deposits the remaining YT into your yield position. LP minimum is enforced onchain. Base spend is denominated in protocol quote-value units and can vary with the exchange rate. SOL pays fees and account rent.";
    } else {
      if (!input.position) throw Error("Select a liquidity position.");
      const key = new PublicKey(input.position);
      const p = await ownedLp(ctx, owner, market.selfAddress, key);
      if (amount > p.lpBalance)
        throw Error("Withdrawal exceeds your LP balance.");
      monitors.push({ key, symbol: "LP units", decimals: 0, read: lpBalance });
      if (input.withdrawOutput === "underlying" && matured) {
        ({ setupIxs, ixs } = market.ixWithdrawLiquidity({
          withdrawer: owner,
          lpIn: amount,
          lpPosition: key,
          minPtOut: 0n,
          minSyOut: 0n,
        }));
        rebuild = async (changes) => {
          const pt = changes[1],
            sy = changes[3];
          if (pt < 0n || sy < 0n || pt + sy === 0n)
            throw Error("Withdrawal is too small.");
          const rent = await c.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
          const temporary = await Promise.all(
            [vault.mintPt, vault.mintSy].map(async (mint) => {
              const seed = randomBytes(8).toString("hex");
              const account = await PublicKey.createWithSeed(
                owner,
                seed,
                TOKEN_PROGRAM_ID,
              );
              return {
                account,
                instructions: [
                  SystemProgram.createAccountWithSeed({
                    fromPubkey: owner,
                    basePubkey: owner,
                    newAccountPubkey: account,
                    seed,
                    lamports: rent,
                    space: ACCOUNT_SIZE,
                    programId: TOKEN_PROGRAM_ID,
                  }),
                  createInitializeAccount3Instruction(account, mint, owner),
                ],
              };
            }),
          );
          const [ptTmp, syTmp] = temporary.map((t) => t.account);
          setupIxs = [
            ...temporary.flatMap((t) => t.instructions),
            createAta(
              owner,
              ata(vault.flavor.mintBase, owner),
              owner,
              vault.flavor.mintBase,
            ),
            createAta(owner, ata(vault.mintYt, owner), owner, vault.mintYt),
          ];
          ixs = market.ixWithdrawLiquidity({
            withdrawer: owner,
            lpIn: amount,
            lpPosition: key,
            minPtOut: 0n,
            minSyOut: 0n,
            ptDst: ptTmp,
            syDst: syTmp,
          }).ixs;
          if (pt > 0n)
            ixs.push(
              ...(
                await vault.ixMergeToBase({
                  owner,
                  amountPy: pt,
                  ptSrc: ptTmp,
                  syDst: syTmp,
                })
              ).ixs,
            );
          if (sy > 0n)
            ixs.push(
              ...(await vault.flavor.preIxs({ signer: owner })),
              await vault.flavor.ixRedeemSy({
                amountSy: sy.toString(),
                redeemer: owner,
                redeemerBaseTokenAccount: ata(vault.flavor.mintBase, owner),
                redeemerSyTokenAccount: syTmp,
              }),
              ...(await vault.flavor.postIxs({ signer: owner })),
            );
          // Generic SY SDK uses sySrc rather than the flavor interface alias.
          // Bind every SY source in this isolated route to the temporary account.
          ixs.forEach((ix) =>
            ix.keys.forEach((k) => {
              if (k.pubkey.equals(ata(vault.mintSy, owner))) k.pubkey = syTmp;
            }),
          );
          // Closing requires empty accounts; changed amounts revert the whole withdrawal.
          ixs.push(
            ...temporary.map((t) =>
              createCloseAccountInstruction(t.account, owner, owner),
            ),
          );
          minimum =
            "All withdrawn PT and SY must redeem, or the entire transaction reverts. Underlying output follows the maturity redemption rate.";
        };
        note =
          "Withdraws into isolated temporary token accounts and redeems matured PT and SY directly into the underlying asset in one transaction. Existing wallet tokens are not spent. Temporary account rent is returned when the transaction succeeds. Changed withdrawal amounts require a fresh simulation.";
      } else if (input.withdrawOutput === "underlying") {
        const build = async (minBaseOut: bigint) => {
          ({ setupIxs, ixs } = await market.ixWithdrawLiquidityToBase({
            owner,
            amountLp: amount,
            minBaseOut,
            lpPosition: key,
          }));
        };
        // The wrapper's constraint protects only the PT→SY conversion leg.
        // First simulate an ordinary withdrawal to separate its SY from swap proceeds.
        ({ setupIxs, ixs } = market.ixWithdrawLiquidity({
          withdrawer: owner,
          lpIn: amount,
          lpPosition: key,
          minPtOut: 0n,
          minSyOut: 0n,
        }));
        let withdrawnSy = 0n;
        rebuild = async (changes) => {
          withdrawnSy = changes[3];
          await build(0n);
        };
        finalize = async (changes) => {
          const totalSy = generic
            ? changes[0]
            : BigInt(Math.floor(Number(changes[0]) / rate));
          const swapSy = totalSy - withdrawnSy;
          if (swapSy <= 1n)
            throw Error(
              "PT conversion is too small to protect. Use PT + SY withdrawal instead.",
            );
          const minSwapSy = minimumOut(swapSy, input.slippageBps);
          const quoteLimit = BigInt(Math.ceil(Number(minSwapSy) * rate));
          if (quoteLimit > BigInt(Number.MAX_SAFE_INTEGER))
            throw Error("Minimum exceeds exact SDK range.");
          await build(quoteLimit);
          underlyingFloor = minimumOut(changes[0], input.slippageBps);
          minimum = `${fromRaw(minSwapSy.toString(), decimals)} SY from PT conversion. Total underlying output is an estimate, not an onchain minimum.`;
        };
        note =
          "Withdraws principal liquidity into the underlying asset atomically. Accrued PT trading fees may be delivered separately as PT and are shown in the simulated receipt. Existing wallet tokens and deposited YT are not spent. Slippage protection applies to the PT-to-SY swap leg; the LP redemption mix and underlying exchange rate can change the total payout. Trading fees and price impact are included in the simulated receipt. SOL pays fees and account rent.";
      } else {
        const build = (minPtOut: bigint, minSyOut: bigint, lpIn = amount) => {
          ({ setupIxs, ixs } = market.ixWithdrawLiquidity({
            withdrawer: owner,
            lpIn,
            lpPosition: key,
            minPtOut,
            minSyOut,
          }));
        };
        // WithdrawLiquidity checks principal minimums before adding accrued fees.
        // A one-unit unsigned probe separates fees from the full wallet receipt;
        // subtracting its tiny principal too makes the floor conservative.
        if (amount <= 1n) throw Error("Use Collect LP fees for a one-unit withdrawal.");
        build(0n, 0n, 1n);
        let feeProbePt = 0n, feeProbeSy = 0n;
        rebuild = async (changes) => {
          feeProbePt = changes[1];
          feeProbeSy = changes[3];
          build(0n, 0n);
        };
        finalize = async (changes) => {
          const principalPt = changes[1] - feeProbePt;
          const principalSy = changes[3] - feeProbeSy;
          const pt =
            principalPt > 1n ? minimumOut(principalPt, input.slippageBps) : 0n;
          const sy =
            principalSy > 1n ? minimumOut(principalSy, input.slippageBps) : 0n;
          if (pt + sy === 0n) throw Error("Withdrawal is too small.");
          minimum = `${fromRaw(pt.toString(), decimals)} PT + ${fromRaw(sy.toString(), decimals)} SY principal, plus accrued fees`;
          build(pt, sy);
        };
        note =
          "Withdraws PT and SY (the standardized yield-bearing token), with separate onchain minimums. YT remains deposited and keeps its accrued claims. SOL pays network fees and account rent.";
      }
      if (amount === p.lpBalance)
        note +=
          " A full withdrawal closes this LP position. Claim available LP rewards before withdrawing the full balance.";
    }
  } else if (op === "split") {
    setupIxs = [
      vault.flavor.mintBase,
      vault.mintPt,
      vault.mintYt,
      vault.mintSy,
    ].map((m) => createAta(owner, ata(m, owner), owner, m));
    ixs = [
      ...(await vault.flavor.preIxs({ signer: owner })),
      await vault.ixStripFromBase({ owner, amountBase: budget }),
      ...(await vault.flavor.postIxs({ signer: owner })),
    ];
    note +=
      " New YT is deposited automatically to earn yield; PT is delivered to your wallet.";
  } else if (op === "merge" || op === "redeem") {
    ({ setupIxs, ixs } = await vault.ixMergeToBase({
      owner,
      amountPy: amount,
    }));
    if (op === "merge") {
      const [walletYt, position] = await c.getMultipleAccountsInfo([
        ata(vault.mintYt, owner),
        yieldKey,
      ]);
      const missing = amount - tokenBalance(walletYt?.data);
      if (missing > 0n) {
        if (ytBalance(position?.data) < missing)
          throw Error(
            "Merge requires matching PT and YT. Wallet plus deposited YT is insufficient.",
          );
        const yt = await YtPosition.loadByOwner(LOCAL_ENV, c, owner, vault);
        ixs.unshift(yt.ixWithdrawYt({ amount: missing }));
      }
      note +=
        " Uses wallet YT first and withdraws any shortfall from deposited YT.";
    } else note += " Matured redemption burns PT only; no YT is required.";
  } else {
    const yt = await YtPosition.loadByOwner(LOCAL_ENV, c, owner, vault);
    if (input.claimKind === "emission") {
      const index = input.emissionIndex;
      const emission = index == null ? undefined : vault.syEmissions[index];
      if (!emission || index == null)
        throw Error("Select an available reward token.");
      const mint = await getMint(
        c,
        emission.mint,
        undefined,
        emission.tokenProgramAddress,
      );
      const dst = ata(
        emission.mint,
        owner,
        false,
        emission.tokenProgramAddress,
      );
      monitors.push({
        key: dst,
        symbol: emission.mint.toBase58().slice(0, 6) + "… reward",
        decimals: mint.decimals,
        read: tokenBalance,
      });
      setupIxs = [
        createAta(
          owner,
          dst,
          owner,
          emission.mint,
          emission.tokenProgramAddress,
        ),
      ];
      ixs = [
        ...(await vault.flavor.preIxs({ signer: owner })),
        yt.ixStageYield({ payer: owner }),
        yt.ixCollectEmission({ owner, emissionIndex: index }),
        ...(await vault.flavor.postIxs({ signer: owner })),
      ];
    } else {
      ({ setupIxs, ixs } = await vault.ixWrapperCollectInterest({
        claimer: owner,
      }));
      ixs.unshift(yt.ixStageYield({ payer: owner }));
    }
    note +=
      " Claims accrued YT interest or the selected YT reward; LP farm rewards are separate.";
  }
  const tables = (
    await Promise.all(
      [...new Map(altKeys.map((k) => [k.toBase58(), k])).values()].map(
        async (k) => (await c.getAddressLookupTable(k)).value,
      ),
    )
  ).filter((t) => t !== null);
  const beforeContext = await c.getMultipleAccountsInfoAndContext(
    monitors.map((m) => m.key),
  );
  const before = beforeContext.value;
  const block = await c.getLatestBlockhash("confirmed");
  const buildTransaction = () => {
    const tx = new VersionedTransaction(
      new TransactionMessage({
        payerKey: owner,
        recentBlockhash: block.blockhash,
        instructions: [
          ComputeBudgetProgram.requestHeapFrame({ bytes: 262144 }),
          ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1000 }),
          ...setupIxs,
          ...ixs,
        ],
      }).compileToV0Message(tables),
    );
    const required = tx.message.staticAccountKeys.slice(
      0,
      tx.message.header.numRequiredSignatures,
    );
    if (
      !required[0].equals(owner) ||
      required.length !== signers.length + 1 ||
      signers.some((s) => !required.some((k) => k.equals(s.publicKey)))
    )
      throw Error("Unexpected transaction signer.");
    if (signers.length) tx.sign(signers);
    if (tx.serialize().length > 1232)
      throw Error("This operation exceeds the Solana transaction size limit.");
    return tx;
  };
  const simulate = async (tx: VersionedTransaction) => {
    const sim = await c.simulateTransaction(tx, {
      sigVerify: false,
      commitment: "confirmed",
      minContextSlot: beforeContext.context.slot,
      accounts: {
        encoding: "base64",
        addresses: monitors.map((m) => m.key.toBase58()),
      },
    });
    if (sim.value.err) {
      console.warn(
        "Position simulation rejected",
        op,
        sim.value.err,
        sim.value.logs?.slice(-14),
      );
      const detail = sim.value.logs
        ?.find((l) => l.includes("Error Message:"))
        ?.split("Error Message:")[1]
        ?.slice(0, 180);
      if (sim.value.logs?.some((l) => l.includes("Return data too large")))
        throw Error(
          "Reward claim simulation failed. No transaction was submitted and no funds were moved. Other rewards can be claimed separately.",
        );
      throw Error(
        `${op} simulation failed: ${detail || JSON.stringify(sim.value.err)}. Check balances, APY range, minimum size and SOL for fees/rent.`,
      );
    }
    if (!sim.value.accounts)
      throw Error("Simulation returned no account changes.");
    return monitors.map(
      (m, i) =>
        m.read(
          sim.value.accounts?.[i]
            ? Buffer.from(sim.value.accounts[i]!.data[0], "base64")
            : null,
        ) - m.read(before[i]?.data),
    );
  };
  let tx = buildTransaction();
  let changes = await simulate(tx);
  if (rebuild) {
    await rebuild(changes);
    tx = buildTransaction();
    changes = await simulate(tx);
  }
  if (finalize) {
    await finalize(changes);
    tx = buildTransaction();
    changes = await simulate(tx);
    if (changes[0] < underlyingFloor)
      throw Error(
        "Underlying output moved below the reviewed simulation tolerance. Simulate again.",
      );
  }
  if (
    (op === "split" || op === "deposit") &&
    (changes[0] >= 0n || -changes[0] > amount)
  )
    throw Error("Simulated settlement debit exceeds the reviewed amount.");
  if (op === "split" && (changes[1] <= 0n || changes[4] <= 0n))
    throw Error("Split did not produce PT and deposited YT.");
  if (
    (op === "deposit" || op === "split") &&
    changes.slice(1).some((x) => x < 0n)
  )
    throw Error("Unexpected existing position debit.");
  if (op === "deposit" && changes[5] <= 0n)
    throw Error("Deposit did not create positive liquidity.");
  if (
    (op === "merge" || op === "redeem") &&
    (changes[1] !== -amount || changes[0] <= 0n)
  )
    throw Error("Redemption balance changes do not match the request.");
  if (op === "redeem" && (changes[2] !== 0n || changes[4] !== 0n))
    throw Error("Matured redemption unexpectedly consumed YT.");
  if (op === "merge" && changes[2] + changes[4] !== -amount)
    throw Error("Merge did not consume matching YT.");
  if (op === "withdraw" && changes[5] !== -amount)
    throw Error("LP debit does not match requested withdrawal.");
  if (op === "withdraw" && changes.slice(0, 5).some((x) => x < 0n))
    throw Error("Unexpected token debit during withdrawal.");
  if (
    op === "withdraw" &&
    input.withdrawOutput === "underlying" &&
    (changes[0] <= 0n || changes.slice(matured ? 1 : 2, 5).some((x) => x !== 0n))
  )
    throw Error(
      "Underlying withdrawal did not settle into the requested assets.",
    );
  if (
    isLpClaim &&
    changes[5] !== (op === "lp-fees" || rewardRefresh ? -1n : 0n)
  )
    throw Error("LP claim changed liquidity beyond its reviewed limit.");
  if (
    isClaim &&
    changes.some(
      (x, i) =>
        x < 0n &&
        !((op === "lp-fees" || rewardRefresh) && i === 5 && x === -1n),
    )
  )
    throw Error("Unexpected token debit during claim.");
  if (isClaim && !changes.some((x) => x > 0n))
    throw Error("No claimable amount at the current protocol rate.");
  if (op === "lp-reward" && (rewardMonitor < 0 || changes[rewardMonitor] <= 0n))
    throw Error("No claimable amount for the selected LP reward.");
  const expiresAt = Date.now() + 30000;
  return {
    operation: op,
    lastValidBlockHeight: block.lastValidBlockHeight,
    transaction: Buffer.from(tx.serialize()).toString("base64"),
    requestId: messageHash(tx),
    expiresAt,
    simulation: "passed",
    minimum,
    note,
    changes: monitors.flatMap((m, i) =>
      changes[i] === 0n
        ? []
        : [
            {
              symbol: m.symbol,
              amount: changes[i].toString(),
              decimals: m.decimals,
            },
          ],
    ),
    authorization: seal({
      provider: "exponent",
      requestId: messageHash(tx),
      messageHash: messageHash(tx),
      taker: input.taker,
      expiresAt,
    }),
  };
}


export async function rolloverSource(address: string) {
  const { vault, decimals, baseSymbol, matured } = await context(address);
  return { mint: vault.flavor.mintBase.toBase58(), symbol: baseSymbol, decimals, matured, ptMint: vault.mintPt.toBase58() };
}
