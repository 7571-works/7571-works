import { PublicKey } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { serverConnection } from "@/lib/solana";
import { exponentFetch } from "@/lib/protocols/exponent";
import { apiError } from "@/lib/http";
import { getUsdPrices, tokenUsdValue } from "@/lib/prices";
import { getYtAccounting } from "@/lib/portfolio-insights";
import { TOKENS } from "@/lib/solana";
import { checkRateLimit } from "@/lib/rate-limit";
export const maxDuration = 60;
export async function GET(req: Request) {
  try {
    checkRateLimit(req, 20);
    const owner = new PublicKey(
      new URL(req.url).searchParams.get("wallet") || "",
    );
    const c = serverConnection();
    const [balance, classic, extensions, history, lp, yt, accounting] =
      await Promise.allSettled([
        c.getBalance(owner),
        c.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
        c.getParsedTokenAccountsByOwner(owner, {
          programId: TOKEN_2022_PROGRAM_ID,
        }),
        c.getSignaturesForAddress(owner, { limit: 25 }),
        exponentFetch(`/balances/user/clmm-lp/${owner}`, 30),
        exponentFetch(`/balances/user/yt/${owner}`, 30),
        getYtAccounting(owner.toBase58()),
      ]);
    const errors: string[] = [];
    const tokens = [classic, extensions].flatMap((result, i) => {
      if (result.status === "rejected") {
        errors.push(`${i ? "Token-2022" : "SPL"} balances unavailable`);
        return [];
      }
      return result.value.value
        .map(({ pubkey, account }) => ({
          account: pubkey.toBase58(),
          mint: account.data.parsed.info.mint as string,
          amount: account.data.parsed.info.tokenAmount.amount as string,
          decimals: account.data.parsed.info.tokenAmount.decimals as number,
        }))
        .filter((t) => BigInt(t.amount) > 0n);
    });
    for (const [label, result] of [
      ["SOL", balance],
      ["Activity", history],
      ["LP", lp],
      ["YT", yt],
    ] as const)
      if (result.status === "rejected")
        errors.push(`${label} data unavailable`);
    let lpRows = lp.status === "fulfilled" ? lp.value : null;
    if (accounting.status === "rejected")
      errors.push("Indexed YT accounting unavailable");
    let prices: Awaited<ReturnType<typeof getUsdPrices>> = {};
    try {
      prices = await getUsdPrices([
        TOKENS[0].mint,
        ...tokens.map((t) => t.mint),
      ]);
    } catch {
      errors.push("USD pricing unavailable");
    }
    const valuedTokens = tokens.map((token) => ({
      ...token,
      usdValue: tokenUsdValue(token.amount, token.decimals, prices[token.mint]),
    }));
    const solUsd =
      balance.status === "fulfilled"
        ? tokenUsdValue(String(balance.value), 9, prices[TOKENS[0].mint])
        : null;
    const values = [solUsd, ...valuedTokens.map((t) => t.usdValue)].filter(
      (value): value is number => value !== null,
    );
    if (Array.isArray(lpRows) && lpRows.length) {
      try {
        const pools = await exponentFetch("/clmm", 60);
        if (Array.isArray(pools))
          lpRows = lpRows.map((row) => ({
            ...row,
            vault_address: pools.find(
              (pool) => pool.address === row.market_address,
            )?.vault_address,
          }));
      } catch {
        errors.push("LP vault links unavailable");
      }
    }
    return Response.json(
      {
        wallet: owner.toBase58(),
        sol: balance.status === "fulfilled" ? balance.value : null,
        tokens: valuedTokens,
        valuation: {
          knownUsd: values.length
            ? values.reduce((total, value) => total + value, 0)
            : null,
          unpricedAccounts: valuedTokens.filter((t) => t.usdValue === null)
            .length,
          solUsd,
          prices,
          oldestPriceTimestamp: Object.keys(prices).length
            ? Math.min(...Object.values(prices).map((price) => price.timestamp))
            : null,
          source: "DefiLlama",
          scope: "Wallet balances only; excludes deposited positions",
        },
        ytAccounting:
          accounting.status === "fulfilled" ? accounting.value : null,
        history: history.status === "fulfilled" ? history.value : null,
        lp: lpRows,
        yt: yt.status === "fulfilled" ? yt.value : null,
        errors,
        fetchedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
