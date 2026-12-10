# Verification status — 30 October 2026

This file replaces older notes that incorrectly described a Jupiter API key as mandatory. Keyless Jupiter order construction and unsigned simulation are implemented; funded signed mainnet execution is still not verified.

## Automated checks

Run pnpm typecheck, pnpm test and pnpm build. The release workflow repeats them and checks route rendering, desktop menu anchoring, Escape dismissal and mobile bounds using deterministic read-only browser fixtures. No CI test signs or spends user funds.

Coverage includes amount precision, APY math, message authorization, forged/expired signatures, preserving LP partial signatures, confirmation retries, quote rounding, price confidence/freshness, API request limits and strategy allocation.

## Production observability

/api/health checks nonempty market discovery, Solana mainnet identity and execution authorization configuration. Vercel runs it daily and records degraded checks in function logs. This is a dependency self-check, not an independent uptime/notification service. No additional paid service is needed. Server errors are logged with route/type metadata without request bodies, credentials or wallet queries.

## Remaining verification boundaries

A passing simulation is not a landed trade. Real browser-extension/hardware/mobile-wallet approval and settlement require a funded wallet controlled by its owner. Positive emission receipts, all vault/flavor variants, and all selectable Jupiter routes are not universally verified. Unsupported Token-2022 settlement and mixed-decimal wrappers remain guarded. Price coverage is partial; absent observations are never treated as zero. Per-instance rate limits are not globally distributed protection.

GitHub Actions first attempted run failed before a runner was assigned (zero steps), so hosted CI is not claimed as verified. The Vercel build command explicitly runs the unit suite before the production build, providing a working release gate without new credentials or services.
