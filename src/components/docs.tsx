import Link from "next/link";
import { EcosystemStrip } from "./ecosystem";
const topics = [
  [
    "What is 7579 Works?",
    "7579 Works is a modular market workspace inspired by ERC-7579 and Biconomy Nexus, with tools for discovering markets, composing allocations and reviewing execution. Current wallet and trading flows settle on Solana. It connects to existing infrastructure and does not deploy a tokenization program, custody assets, or manage a treasury.",
  ],
  [
    "Composable market primitives",
    "A yield-bearing position can be separated into a principal claim and future yield rights for a specified maturity. Exponent’s standardized-yield (SY) and vault accounting determine denominations, backing and redemption rules.",
  ],
  [
    "Principal and fixed yield",
    "Principal is the interface label for the principal claim at maturity in the vault’s denomination. The effective implied APY is (redemption / price)^(365 / days) − 1. Both values must use the same units. Fixed yield does not remove credit, depeg, contract or exchange-rate risk.",
  ],
  [
    "Yield Rights and future income",
    "Yield Rights is the interface label for future yield exposure until expiry. Its value depends on future rates, time remaining, fees and underlying performance. A purchase of Yield Rights can lose 100%. Rewards and points should not be assumed to have cash value. Deposited Yield Rights and wallet Yield Rights can have different claim mechanics.",
  ],
  [
    "Authorize a Principal or Yield Rights operation",
    "Choose a market, select Principal or Yield Rights and buy or sell, then preview the CLMM quote. 7579 Works resolves the actual settlement token from onchain vault state. Connect a wallet, get an executable quote, review the minimum output and approve. Yield Rights buys deposit into your yield position; Yield Rights sells withdraw from it. Simulation must pass before signing. Orderbook-only, matured, Token-2022 settlement and unsupported conversions are unavailable.",
  ],
  [
    "Liquidity operations",
    "CLMM positions cover a rate range rather than a traditional order book. Trading changes the Principal/SY inventory and fees depend on volume and time in range. LP balances are liquidity units, not dollars. 7579 Works constructs deposits and percentage withdrawals; withdrawals can return underlying assets or Principal and SY. Before maturity, underlying withdrawal protects the Principal conversion leg; total payout varies with the LP mix and exchange rate. After maturity, isolated temporary token accounts must redeem completely and close in the same transaction, protecting existing wallet balances. LP fee collection releases 1 raw LP unit and includes its principal. Farm reward refresh releases 1 raw LP unit; empty positions can claim staged rewards. Claims must pass an onchain simulation; if a claim fails, no transaction is submitted. Review the simulation before signing.",
  ],
  [
    "Settlement, redemption & claims",
    "Principal redemption follows vault backing, SY exchange rates and maturity rules. Do not assume one Principal redeems for one unit of the original underlying. Split deposits Yield Rights automatically; merge uses wallet Yield Rights and then deposited Yield Rights. Open a vault address in the trading terminal to redeem matured Principal or claim interest and supported emissions. Each operation is simulated before wallet approval; protocol exchange rates can change between simulation and execution.",
  ],
  [
    "Asset routing through Jupiter",
    "The SOL, USDC and discovered market-asset swap form requests a Jupiter Swap API V2 order, checks mainnet, simulates the unsigned transaction and asks your wallet to sign. The signed transaction is sent to Jupiter execute. 7579 Works reports confirmation only after RPC confirms the signature without an error. A pending result must be checked before trying again.",
  ],
  [
    "Data sources & model conventions",
    "Rates and market prices come from Exponent’s public indexed API. Retrieval times indicate when 7579 Works obtained the response, not when every underlying field was indexed. Market size is displayed in the market’s quote asset. Liquidity/depth and volume are withheld where units or intervals are uncertain. Calculators use ACT/365 effective compounding and explicit assumptions.",
  ],
  [
    "Account visibility",
    "Native SOL and SPL / Token-2022 balances come from Solana RPC. Deposited Yield Rights and CLMM positions come from Exponent’s indexer. This is partial coverage: escrow, vault, or unrecognized token positions may not appear. Recent high-confidence DefiLlama prices value supported wallet balances in USD, excluding unpriced and deposited assets. Exponent indexed Yield Rights cost basis, realized P&L in source accounting units, and claimed yield/reward USD values are shown separately. This is not complete tax accounting.",
  ],
  [
    "Connected infrastructure",
    "ERC-7579: read-only inspection of deployed account identity, execution-mode support and module-type support on Ethereum, Base and Arbitrum. Compatible Nexus addresses can be inspected; no account deployment, gas sponsorship or module installation is enabled. Exponent: live discovery, history, wallet positions, native CLMM Principal/Yield Rights buy/sell, liquidity deposits and withdrawals, split, merge, matured Principal redemption, and yield claims. Availability depends on vault compatibility, balances, maturity and successful simulation. Jupiter: V2 order/sign/execute with keyless access and optional API key. Both require wallet approval and mainnet RPC. No funded signed transaction is claimed. RateX and Kamino remain external links and educational analysis only.",
  ],
  [
    "Open source and licenses",
    "7579 Works is independently implemented. No FENT source, restricted Exponent core code or strategy-recipe code is copied. Native execution uses the pinned official Exponent SDK. The SDK-linked application source is published under AGPL-3.0. View the repository for the complete source and integration notes.",
  ],
];
export function Docs({ kind = "docs" }: { kind?: string }) {
  if (kind === "privacy")
    return (
      <article className="prose">
        <h1>Your data & privacy</h1>
        <p>
          7579 Works requires no account. Preferences and watchlists are stored in
          your browser. Connecting a wallet exposes its public address to the
          application; balances and activity are requested from Solana RPC and
          Exponent. Swap requests send the public wallet address and trade
          parameters to Jupiter. USD pricing sends token mint identifiers, not
          wallet addresses, to DefiLlama.
        </p>
        <p>
          Hosting, RPC and protocol providers may process IP addresses and
          request metadata under their own policies. 7579 Works does not request
          seed phrases, private keys or custodial access. There is no
          application analytics or advertising tracker configured. Operational
          error logs omit request bodies and wallet query strings. Disconnect
          your wallet and clear local preferences in Settings to remove
          browser-stored choices.
        </p>
        <Link href="/settings">Manage local preferences</Link>
      </article>
    );
  if (kind === "terms")
    return (
      <article className="prose">
        <h1>Workspace terms</h1>
        <p>
          7579 Works provides informational tools and interfaces to independent
          third-party protocols. It does not provide investment advice,
          guarantee returns or warrant third-party data accuracy. You retain
          custody and authorize every wallet transaction.
        </p>
        <p>
          You are responsible for verifying addresses, amounts, fees, approvals
          and applicable legal requirements. Blockchain transactions may be
          irreversible. Provider availability and functionality may change. No
          affiliation with Biconomy, Rhinestone, ZeroDev, Safe, Exponent or Jupiter is
          implied. Review provider terms before using external services.
        </p>
        <Link href="/risks">Read the risk disclosures</Link>
      </article>
    );
  if (kind === "risks")
    return (
      <article className="prose">
        <h1>Execution risk framework</h1>
        <p>
          Yield is compensation for risk. A displayed APY is neither a guarantee
          nor an estimate of your return in fiat currency.
        </p>
        {[
          [
            "Smart contracts",
            "Exploits, faulty accounting, upgrades and compromised authorities can cause loss. 7579 Works does not add an audit guarantee to an underlying protocol.",
          ],
          [
            "Underlying assets",
            "Slashing, credit losses, restaking, depegs, withdrawal queues and exchange-rate reductions can affect principal and yield.",
          ],
          [
            "Liquidity and maturity",
            "Selling before maturity may realize a loss. Routes may have no liquidity or large price impact. Yield Rights expire; LP positions can move out of range.",
          ],
          [
            "Leverage",
            "Borrowing adds liquidation, oracle and variable funding risks. External strategies require independent health-factor and collateral checks.",
          ],
          [
            "Data and execution",
            "API observations can be delayed. Quotes expire. RPC outages can leave confirmation unknown. Inspect the transaction signature before retrying.",
          ],
          [
            "Wallet security",
            "Review every approval in your wallet. Never share a private key or seed phrase. Confirm the provider domain and token mint.",
          ],
        ].map(([h, p]) => (
          <section key={h}>
            <h2>{h}</h2>
            <p>{p}</p>
          </section>
        ))}
      </article>
    );
  return (
    <article className="prose">
      <p className="eyebrow">7579 Works KNOWLEDGE BASE</p>
      <h1>The architecture of intentional execution.</h1>
      <p>A field guide to ERC-7579, Biconomy Nexus and the market operations available in this workspace.</p>
      <EcosystemStrip />
      <section id="erc-7579" className="modular-docs">
        <h2>ERC-7579 / Minimal modular smart accounts</h2>
        <p>ERC-7579 defines common interfaces for smart accounts and interchangeable modules. It separates account capabilities into four module types so developers can extend an account without rebuilding its core.</p>
        <div className="module-types">
          <div><strong>01 / Validators</strong><p>Check whether an operation is authorized by the account’s configured rules.</p></div>
          <div><strong>02 / Executors</strong><p>Allow installed modules to initiate calls through the account.</p></div>
          <div><strong>03 / Fallback handlers</strong><p>Extend the account with additional interfaces and call handling.</p></div>
          <div><strong>04 / Hooks</strong><p>Run checks or logic around account execution.</p></div>
        </div>
        <p>Rhinestone, ZeroDev, Biconomy and other contributors develop accounts and tooling around this shared interface. Ecosystem logos identify reference technologies, not 7579 Works integrations or partnerships.</p>
      </section>
      <section id="biconomy" className="modular-docs">
        <h2><img src="/ecosystem/biconomy.jpeg" alt="Biconomy official logo" /> Biconomy / Nexus</h2>
        <p>Nexus is Biconomy’s ERC-7579 modular smart account. Its architecture separates validation, execution, hooks and fallback handling. This provides the foundation for configurable permissions and composable account behavior.</p>
        <p>Smart Account Studio reads deployed ERC-7579 account identities, execution modes and module-type support on Ethereum, Base and Arbitrum, including compatible Biconomy Nexus accounts. Support is not proof of an installed module or a verified implementation. The current application uses Solana wallets, Exponent market transactions and Jupiter swaps. It does not yet deploy Nexus accounts, install ERC-7579 modules, sponsor gas or enable smart sessions.</p>
      </section>
      <nav className="docs-index">
        <a href="#erc-7579">ERC-7579 architecture</a>
        <a href="#biconomy">Biconomy Nexus</a>
        {topics.map(([title], i) => (
          <a key={title} href={"#topic-" + i}>
            {title}
          </a>
        ))}
      </nav>
      {topics.map(([title, body], i) => (
        <section id={"topic-" + i} key={title}>
          <h2>{title}</h2>
          <p>{body}</p>
        </section>
      ))}
    </article>
  );
}

