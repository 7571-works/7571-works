# Third-party notices

7571 Works uses @exponent-labs/exponent-sdk 0.9.32, published by Exponent Labs under AGPL-3.0. This release of the SDK-linked application is made available under AGPL-3.0; see LICENSE. Complete 7571 Works application source and build configuration are available at https://github.com/7571-works/7571-works through the app's persistent source link. The unmodified SDK and exact transitive dependency versions are identified in pnpm-lock.yaml and available from the npm registry. Upstream copyright and license notices remain in installed packages.

No Exponent onchain program code is copied or redeployed. 7571 Works constructs instructions for existing deployed programs through the official SDK. The BUSL-licensed exponent-core checkout is research-only and excluded from source and deployment.

Other dependencies retain their respective upstream licenses. No private key, API credential or order-signing secret forms part of the public source.

Token artwork in `public/tokens/` is sourced from the public Exponent token CDN (`https://cdn.exponent.finance/tokens/<mint>.svg`), as used by its market interface. These marks identify their respective assets and remain the property of their respective owners. The mapping is recorded in `src/lib/token-icons.json`. 7571 Works does not claim ownership of or endorsement by those brands.

SOL and USDC artwork is sourced from the Solana Labs token registry at `https://github.com/solana-labs/token-list/tree/main/assets/mainnet`, under the respective token mint directories. Original brand colors and proportions are preserved.
