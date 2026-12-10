# 7571 Works

Explore Solana yield markets, compare principal and yield tokens, and review wallet-signed trades. [Open the live site](https://7579works.xyz/).

## Run

Node 22+ and pnpm 11.25.0:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

## What works / what is external

- Live Exponent market discovery with schema validation, source/retrieval timestamps, search, sorting, protocol/rate/maturity filters and persistent watchlists.
- Sourced PT/YT price and implied-rate charts; maturity comparison, spread monitor, explicit-assumption PT/YT calculators and equal-weight maturity planner.
- Wallet Standard connectivity via Wallet Adapter. Native SOL, SPL/Token-2022 accounts, indexed YT and CLMM positions, recent onchain activity, position links, and CSV balance export. Coverage is partial. Supported wallet assets receive timestamp/confidence-checked DefiLlama USD estimates; indexed YT accounting and claimed rewards are shown separately.
- Live indicative Jupiter quotes for SOL, USDC and discovered underlying market assets, verified without credentials where the public endpoint permits. Jupiter V2 order → simulate → wallet sign → execute → RPC confirm. **Keyless execution is enabled; no real funded signed trade is yet verified.**
- Native Exponent CLMM PT/YT buy/sell, liquidity deposits/withdrawals, split, merge, matured PT redemption, and interest/emission claims. Every order checks onchain identities and eligibility, simulates balance changes, and requires wallet signing. Liquidity withdrawals can settle directly into the underlying asset or return PT and SY. Active-pool settlement protects the PT conversion leg, not the total payout. Matured pools redeem withdrawn PT and SY through isolated temporary accounts that must close empty in the same transaction; existing wallet tokens cannot be spent. LP fees are collected by releasing 1 raw LP unit; farm token rewards are refreshed and claimed by releasing 1 raw LP unit. Empty positions can claim staged rewards without removing liquidity. Underlying-reward claims remain subject to the deployed protocol’s return-data limit. Open archived vaults by address in the trading terminal. RateX/Kamino strategies remain informational/external.
- Responsive homepage, terminal, documentation, risks, privacy, terms, settings, local preferences, favicon, social preview, robots and sitemap.

Native transaction flows require funded wallet approval; unsigned simulation is not a completed trade. See [integration evidence and exact limitations](docs/INTEGRATIONS.md).

## Environment

| Variable                     | Purpose                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `SOLANA_RPC_URL`             | Server-only mainnet RPC. Defaults to public Solana RPC, subject to rate limits. |
| `JUPITER_API_KEY`            | Optional server-only Jupiter key for higher rate limits.                        |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Optional browser-safe RPC for Wallet Adapter. Never put secrets here.           |
| `NEXT_PUBLIC_SITE_URL`       | Production origin for sitemap; Vercel production URL is a fallback.             |

No signing keys, treasury, token deployment or database required. Configure secrets in Vercel project environment settings, never in Git. Missing services return explicit errors. Users pay their own fees and approve signatures.

## Structure

Next.js App Router, TypeScript, React, Tailwind, Lucide, TanStack Query, Zod, Recharts, Solana Wallet Adapter and web3.js. Typed protocol capabilities live in `src/lib/protocols`; server API handlers in `src/app/api`; financial models in `src/lib/analytics.ts`; UI in `src/components`. Financial calculations use effective ACT/365 compounding; transaction amounts use bigint.

Market reads cache for 60 seconds, history for five minutes, and browser discovery polls every two minutes. Wallet requests are private/no-store. There is no general-purpose open RPC proxy. Server-side transaction messages are HMAC-bound to the order, wallet, and 30-second expiry. Partial failures remain visible.

## Deploy

Connect `7571-works/7571-works` to Vercel using the Next.js preset and Node 22 or 24. Install with `pnpm install --frozen-lockfile`; build with `pnpm build`. Configure the server-only API/RPC credentials in production. Deploy `main`; inspect deployment logs, then verify `/`, `/markets`, `/trade`, `/api/markets`, and `/api/network`.

## Validation boundaries

Unit tests cover denomination-aware annualization, inverse pricing, YT expiry/loss, fees, bigint precision, input bounds and authorization integrity. Browser tests exercise routes, live discovery, search, saved watchlists, calculators, disconnected wallets and mobile layout. Wallet signing and live swaps require a human-controlled funded wallet; never automate real spending to pass tests.

## Reference and branding policy

No FENT, Exponent core, or strategy recipe source is copied. Reference review is recorded in `docs/INTEGRATIONS.md`. 7571 Works is not affiliated with or endorsed by Pendle Finance or the integrated providers.

## Transaction authorization and licensing

`ORDER_SIGNING_SECRET` is a server-only random secret (at least 32 characters) for short-lived order authorization. It is configured in production. Generate locally with a cryptographic random generator; never commit it.

The SDK-linked application is published under AGPL-3.0; see LICENSE and THIRD_PARTY_NOTICES.md. Source is available through the in-app source link.

## Release hardening — 30 October 2026

- CI runs type checking, tests, production build and deterministic desktop/mobile browser smoke checks on pushes and pull requests.
- A daily Vercel cron checks `/api/health` and records failures in hosting logs. It fits the Hobby daily schedule. The GitHub health workflow remains available for manual dispatch.
- Structured server error logs omit wallet addresses, request bodies and query strings. Page failures offer recovery.
- Bounded per-instance rate limiting protects expensive reads and transaction preparation. This is not distributed global rate limiting.
- Strategy ladders can be reviewed and executed one independently signed PT leg at a time for matching underlying tokens. There is no background signing, automatic rebalancing or atomic multi-leg guarantee.
- Market cards show sourced market size, estimated CLMM pool value, and historical LP fee APY. The app does not relabel these as executable depth or 24h volume.

GitHub Actions first attempted run failed before a runner was assigned (zero steps), so hosted CI is not claimed as verified. The Vercel build command explicitly runs the unit suite before the production build, providing a working release gate without new credentials or services.


## 7571 Works Zap

`/zap` combines SOL/USDC funding and Exponent PT/YT purchases in a guided, wallet-approved flow. The market homepage and desktop/mobile navigation link directly to Zap. The complete indicative route is checked before funding, including onchain settlement identity and downstream CLMM availability.

Each leg is independently quoted, simulated and signed; this is not an atomic swap-plus-purchase. After the funding swap, the next purchase uses the confirmed transaction's net settlement-token receipt, excluding pre-existing balances. Submitted signatures are retained in wallet-scoped session storage for recovery after reload. Failed yield purchases can retry the yield leg without repeating funding. Wrapped SOL settlement is currently excluded; supported non-native classic SPL settlement assets use the existing adapters.

Validation: 30 unit tests, including exact receipt arithmetic and isolation of prior balances. Real funded wallet signing remains unverified; no transaction is submitted automatically.


## Yield Lab

`/lab` is an interactive YT scenario workspace, accessible from the homepage, navigation and each market's trading terminal. Users can seed entry price and APY from a live market snapshot or use explicit custom inputs. The model includes holding period, early-sale assumptions, entry/exit trading fees, yield fees and configurable yield-bearing notional per YT. It shows projected income, sale proceeds, net P/L, ROI, breakeven APY, a sensitivity chart and five comparison scenarios. YT residual value is forced to zero at maturity. Linear price decay is labeled as a scenario assumption, not a protocol quote. All calculations use quote-asset units, constant future APY and ACT/365 effective compounding; live execution remains in the existing trading terminal. Seven additional unit tests cover expiry, fees, notional, breakeven and invalid inputs.

## Yield Radar

`/radar` ranks unexpired CLMM markets by indexed implied APY or maturity, with denomination, horizon, search and shared watchlist filters. It is linked from the homepage and navigation. Read-only size checks reuse the Zap quote endpoint for SOL/USDC funding and PT output, with up to six markets per scan and two concurrent requests. Individual failures remain visible. Rankings are not quote-adjusted returns; each yield retains its quote denomination. Quotes show their timestamp, estimated/minimum PT and funding route, and require fresh pricing and wallet approval in Zap to trade. Links open the selected market in Zap, Yield Lab or the terminal. Three tests cover ranking, expiry, unsupported pools, combined filters and missing yields.

## Rollover Engine

`/rollover` provides wallet-approved PT rollover with visible entry points on the homepage, navigation, portfolio and trading pages. Source PT is redeemed after maturity or sold before maturity. The destination must be a distinct active CLMM vault with the same onchain settlement mint and decimals; Token-2022 and wrapped SOL settlement remain unsupported. Older vaults can be entered by address. Each leg is independently simulated and approved; this is not an atomic or scheduled auto-rollover.

The reinvestment budget is the confirmed exit transaction’s net wallet receipt, checked against the exact source PT debit. Pre-existing settlement balances are excluded. Transaction IDs and expiry heights are saved in wallet-scoped session storage before broadcast; pending transactions cannot be repeated. Confirmed failures or finalized expiry without a recorded signature unlock retry for only that leg. If the destination becomes unavailable, proceeds remain in the wallet. Seven tests cover receipt isolation, precision, ownership, mismatched amounts/decimals, destination selection and signature encoding. Funded wallet signing is not part of automated verification.

## Income Ladder

`/income-ladder` is a dedicated PT funding planner with homepage, navigation, portfolio and Strategies entry points. Users allocate a SOL/USDC budget across two to six markets and at least two maturity dates, with equal or custom integer weights. Presets span available dates and choose alphabetically within a date. Allocation arithmetic uses base-unit integers and preserves the full funding budget. The maturity schedule shows allocations, not coupon payments or projected payouts; no combined cross-asset APY is displayed.

Read-only quote checks reuse Zap, two requests at a time, with per-rung failure states. Each rung opens Zap with its exact funding amount, token and market prefilled; Zap obtains fresh pricing and requires wallet approval for every transaction. Plans are retained in same-tab session storage and are explicitly distinguished from purchased positions. This is not an atomic basket or automated income distributor. Five tests cover budget conservation, weighted precision, duplicate/expired markets, allocation validation and maturity presets.


## APY Trigger Orders

`/triggers` saves browser-local PT buy/sell conditional orders, with above/below indexed implied APY thresholds, bounded expiry, pause/resume/cancel, and receipt states. The page checks fresh market data every 30 seconds while open. Review uses the existing simulated yield trading panel with the amount locked. The server checks the condition before quote construction, after simulation, before wallet approval, and before submission; the condition is included in the HMAC-sealed transaction authorization. Expired, missing, matured, inactive and unavailable-market conditions fail closed. There is no unattended keeper, escrow or reserved balance. Conditions concern indexed market APY, not realized execution APY; minimum-output limits remain enforced onchain. Saved orders are local to the browser and do not sync between devices.

## Position Stress Test

`/stress` models PT and YT scenarios from editable market snapshots or custom inputs. Supports wallet-token quantities, portfolio/terminal deep links, timing, yield shocks, recovery loss, USD conversion, liquidity haircuts and fee assumptions. PT is discounted redemption; YT uses compounded positive yield and an explicitly labeled linear residual-price approximation, with zero sale value at maturity. Results compare against current entered value, not historical cost basis. USD prices and notional/redemption defaults are assumptions, not fetched oracle prices. Scenario CSV includes inputs. Read-only: no signing or transaction execution.
