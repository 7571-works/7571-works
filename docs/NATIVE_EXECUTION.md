# Native execution verification — 29 October 2026

The production configuration now includes a generated server-only ORDER_SIGNING_SECRET. Jupiter keyless order and execution are supported by the official developer-platform changelog (https://developers.jup.ag/changelog/developer-platform). An optional JUPITER_API_KEY increases limits; it is no longer a prerequisite.

## Architecture

Jupiter uses V2 order, unsigned simulation, wallet signature, V2 execute and mainnet RPC confirmation. Exponent uses SDK 0.9.32 CLMM wrappers, onchain market/vault/mint checks, safe numeric bounds, lookup tables, compute/heap budgets, unsigned simulation, wallet signature and RPC relay. Authorization binds provider, exact message hash, wallet and expiry. The relay verifies the Ed25519 wallet signature, not merely the presence of signature bytes.

Exponent generic wrapper budgets and limits are quote-value denominated. 7571 Works derives the actual underlying settlement token from onchain flavor state, converts displayed token estimates into wrapper quote-value bounds, and exposes those bounds and the exchange-rate caveat in the form. Simulated input/output token deltas and deposited YT deltas are independently checked. YT buys deposit into the yield position; sells use deposited YT. Small dust trades may fail slippage checks because of integer rounding and are not forced through.

## Live unsigned evidence

Using a public recent market participant address solely for sigVerify:false simulations, the ONyc CLMM passed PT buy, PT sell, YT buy and deposited-YT sell. No private key for that address is held, requested or used. Jupiter SOL→USDC also returned a transaction and passed mainnet simulation without an API key. These are simulation results, not signed trades or proof of settlement.

All six position-management operations also passed unsigned mainnet simulations locally: liquidity deposit, percentage withdrawal, split, merge, matured PT redemption and interest claim. Deposit used 0.01 ONyc and a 12–19% APY range; withdrawal used 0.1% of an existing LP position. A public holder's matured 0.001 PT redeemed to 0.00086171 ONyc without burning YT. A separate public yield holder's claim simulated a 2.725743934 ONyc receipt. These amounts are observations, not future quotes. Empty interest correctly failed with “No claimable amount at the current protocol rate.” Emission claims are implemented but positive emission receipt has not been verified.

## Scope

PT/YT trading requires an active supported CLMM. Position management additionally implements LP deposits and percentage withdrawals, split, merge, matured PT redemption, interest claims and supported emission claims. Archived vaults can be opened by address without an active market listing; vault ownership and maturity are checked onchain. Token-2022 settlement assets, mixed-decimal wrappers and unsupported base conversions fail explicitly. Other market/flavor combinations are not claimed as tested simply because discovery lists them.

LP deposits use aligned APY ticks and an onchain minimum LP amount. A generated position-account signer partially signs the transaction; the user's wallet must still sign as payer. Withdrawals return PT and SY separately, with separate onchain minimums; they do not sell PT or withdraw deposited YT. Split deposits its newly minted YT, merge uses wallet YT before withdrawing any shortage from deposited YT, and matured PT redemption burns no YT. Core conversions follow the protocol exchange rate at execution and have no AMM minimum-output instruction. Claims reject when no positive receipt is simulated. LP discovery failures remain visible rather than appearing as zero balances.

No funded signed mainnet trade has been performed. The browser fixture refuses all signatures, and its test blocks submission requests. Wallet-extension/hardware signing and landed-trade confirmation still need a real funded wallet. Public RPC and keyless Jupiter rate limits can interrupt quote building; failures remain visible.

## Checks completed

16 automated tests passed, including forged signatures, tampered messages and expired authorizations. TypeScript passed. Earlier production-build API checks passed all four Exponent trading simulations plus Jupiter; every attempted unsigned relay request was rejected before submission. The current management browser test reached approval for split, liquidity deposit and liquidity withdrawal, and handled deliberate wallet rejection with zero relay requests. It verified the empty claim message and archived-vault lookup with an onchain matured flag. Management forms passed 1440, 768 and 390 pixel width checks with no horizontal overflow. The local production build passed all six management simulations and rejected each unsigned relay request. The additional signer test verifies that wallet signing preserves the LP account signature. Production checks are repeated after deployment.


Production runtime correction: Vercel's loader rejected rpc-websockets requiring ESM-only uuid 14. The transitive dependency is pinned to uuid 11.1.0, and the SDK was verified under Node with require(ESM) disabled. This pin is recorded in pnpm-workspace.yaml and pnpm-lock.yaml.


