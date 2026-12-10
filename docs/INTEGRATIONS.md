# Integration evidence and limitations

## Exponent

Verified public GET `/markets` at `https://api.exponent.finance` returns real PT/YT market records. Runtime validates each record with Zod and withholds malformed records. Price fields are denominated in `quoteAsset`; APYs are decimals. `totalMarketSize` is shown in quote-asset units. Do not sum unlike assets.

GET `/implied-apy-chart?vaultAddress=...&timeframeSeconds=...&limit=5000` supplies historical observations. The limit returns earliest observations; the UI discloses this rather than claiming uninterrupted recent candles. `/balances/user/clmm-lp/:wallet` and `/balances/user/yt/:wallet` supply indexed positions. RPC supplies wallet token accounts and recent signatures.

The documented `liquidity` description and raw-looking examples disagree; it is deliberately withheld. Market cards instead use documented raw CLMM SY/PT balances multiplied by current quote-asset rates for estimated pool value; this excludes orderbook/legacy liquidity and is not executable depth. Historical LP fee APY uses the explicit tradingFeeApy field. 24h market volume and executable ±10% depth remain unavailable.

Native PT/YT CLMM buy/sell and position management use pinned official SDK 0.9.32. Orders validate live vault/mint identities, settlement units, slippage where supported, expiry, actual simulated wallet deltas and signatures. See [native execution verification](NATIVE_EXECUTION.md). LP deposits create a concentrated position with an onchain LP minimum; percentage withdrawals return PT and SY with separate minimums, without forcing a PT swap. Split deposits YT; merge combines wallet and deposited YT; matured PT redemption does not burn YT. Interest and available emission claims require a positive simulated receipt. Core conversions follow protocol exchange rates, not AMM minimum-output bounds. Archived vaults can be opened by address and verified directly onchain. Strategy recipes use vault-owned balances and are not a drop-in personal-wallet integration.

## Jupiter

Uses only `https://api.jup.ag/swap/v2/order` and `/execute`. Keyless access is enabled; `JUPITER_API_KEY` is optional for higher limits. Enables SOL, native USDC and underlying assets discovered from validated Exponent markets, with executable token decimals checked onchain. Supports classic SPL settlement; Token-2022 is not enabled. Uses canonical mints with canonical mints and exact bigint input arithmetic. Server checks mainnet genesis, requested route/amount/slippage, required signer, simulation, and seals the transaction message plus request ID and expiry using a dedicated server-only `ORDER_SIGNING_SECRET` HMAC. Execute rejects changed or expired messages. The browser uses the connected wallet, prevents duplicate clicks, and confirms the resulting signature through RPC before reporting success. Identical signed transaction retransmission is idempotent on Solana.

Keyless executable order construction and unsigned mainnet simulation passed for SOL→USDC. No funded signed execution is claimed. RFQ simulation may fail when maker completion is required; these routes fail closed. Provider routes are not independently audited by 7571 Works; wallet review is mandatory.

## Solana and others

Wallet Adapter discovers Wallet Standard wallets; no private key is requested or stored. Native SOL, SPL and Token-2022 balance requests run independently and failures are not replaced with zero. Public RPC can be rate limited and unsuitable for production traffic. A dedicated mainnet RPC is recommended.

RateX and Kamino are external execution only. No integrated leverage, margin health, collateral verification or looping. Jito/Marinade/other assets appear only when actual Exponent markets list them. Orca, Raydium and Meteora are not directly integrated; Jupiter chooses available routing, and 7571 Works makes no claim that a particular venue is used.

## Reference reuse

FENT was inspected for navigation, mock data, auctions and wallet connectivity. No reuse license was found, and no source was copied. Its simulated submissions and devnet configuration were not adopted. Exponent core is BUSL-1.1 with no additional use grant and change date 2028-01-01; no core code or deployment artifacts are shipped. Recipe source was inspected, not copied. The SDK-linked application is published under AGPL-3.0; see THIRD_PARTY_NOTICES.md.

Primary docs: https://docs.exponent.finance/llms.txt, https://developers.jup.ag/docs/swap/order-and-execute, https://kamino.com/docs, https://docs.rate-x.io/ratex.

## Portfolio valuation and accounting

Wallet prices come from https://coins.llama.fi/prices/current using mint identifiers. Only finite positive prices with confidence >= 0.9 and timestamps within one hour are accepted. USD subtotals exclude unpriced accounts and deposited positions. YT accounting comes from Exponent /positions/yt/user/:wallet; raw accounting P&L is divided by documented decimals but never labeled USD. Claimed interest and emissions retain the source USD denomination. These are indexed estimates, not complete tax lots or proof of liquidation proceeds.
