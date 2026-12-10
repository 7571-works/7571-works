"use client";
import Link from "next/link";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { useMarkets } from "@/hooks/data";
import { daysRemaining, pct } from "@/lib/analytics";
import { MarketTable } from "./markets";
import { State, LoadingRows } from "./ui";
import { Mark } from "./shell";
import { Calculator } from "./calculator";
export function Home() {
  const q = useMarkets();
  const active = (q.data?.markets || []).filter(
    (m) => daysRemaining(m.maturityDateUnixTs) > 0,
  );
  const featured = active
    .slice()
    .sort((a, b) => (b.totalMarketSize || 0) - (a.totalMarketSize || 0))
    .slice(0, 5);
  return (
    <>
      <div className="hero-board">
        <section className="hero-copy">
          <p className="eyebrow">ERC-7579 / MODULAR ACCOUNT THINKING</p>
          <h1>
            Trade the
            <br />
            <span>Next Market Move.</span>
          </h1>
          <p className="hero-description">
            A market workspace inspired by ERC-7579 and Biconomy Nexus.
            Discover markets, trade Principal and Yield Rights,
            and explore advanced onchain yield strategies.
          </p>
          <div className="hero-actions">
            <Link className="primary button" href="/markets">
              Explore Market Routes <ArrowUpRight size={18} />
            </Link>
            <Link className="text-link" href="/trade">
              Launch Trading Terminal <ArrowRight size={17} />
            </Link>
          </div>
          <div className="hero-bottom">
            <span>Built for Solana.</span>
            <span>Independent. Non-custodial.</span>
          </div>
        </section>
        <section
          className="yield-art"
          aria-label="Yield separates into principal and future income"
        >
          <div className="art-heading">
            <span>One asset. Two possibilities.</span>
            <span>Principal + Yield Rights</span>
          </div>
          <div className="split-diagram">
            <div className="underlying-node">
              Yield-bearing asset<span>Today</span>
            </div>
            <div className="split-lines">
              <i />
              <i />
            </div>
            <div className="split-tokens">
              <div>
                <b>Principal</b>
                <span>Your principal.</span>
                <small>Redeem at maturity</small>
              </div>
              <div>
                <b>Yield Rights</b>
                <span>Your possibilities.</span>
                <small>Earn future yield</small>
              </div>
            </div>
          </div>
          <div className="art-footer">
            <span>
              Separate the asset.
              <br />
              Choose your exposure.
            </span>
            <ArrowUpRight size={32} />
          </div>
        </section>
        <Link href="/markets" className="hero-tile">
          <span>Discover Solana yield opportunities</span>
          <div>
            <strong>{q.data ? active.length : "—"}</strong>
            <span>
              active markets
              <br />
              from Exponent
            </span>
            <ArrowUpRight />
          </div>
        </Link>
        <Link href="/rates" className="hero-tile">
          <span>Advanced interest rate trading</span>
          <div>
            <strong>Fixed.</strong>
            <span>
              Lock in a rate.
              <br />
              Hold to maturity.
            </span>
            <ArrowUpRight />
          </div>
        </Link>
        <Link href="/trade" className="hero-tile">
          <span>Trade future yield</span>
          <div>
            <strong>Variable.</strong>
            <span>
              Take a view on
              <br />
              what comes next.
            </span>
            <ArrowUpRight />
          </div>
        </Link>
      </div>
      <section className="home-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE MARKET, IN REAL TIME</p>
            <h2>Put your yield to work.</h2>
          </div>
          <Link href="/markets">
            All markets <ArrowUpRight size={18} />
          </Link>
        </div>
        <div className="home-market">
          <div className="table-status">
            <span className="live-dot">
              {q.data ? "Live source · Exponent" : "Market discovery"}
            </span>
            <span>Prices and yields are indicative</span>
          </div>
          {q.isPending ? (
            <LoadingRows />
          ) : q.isError ? (
            <State
              title="Market feed temporarily unavailable"
              detail={q.error.message}
              retry={() => q.refetch()}
            />
          ) : (
            <MarketTable markets={featured} compact />
          )}
        </div>
        <div className="market-disclosure">
          Data retrieved{" "}
          {q.data ? new Date(q.data.fetchedAt).toLocaleTimeString() : "—"}. Principal /
          Yield Rights trades are reviewed and submitted inside 7571 Works.{" "}
          <Link href="/docs">Integration details ↗</Link>
        </div>
      </section>
      <section className="explain-board">
        <div className="explain-title">
          <p className="eyebrow">COMPOSABLE MARKET WORKFLOWS</p>
          <h2>
            Your yield.
            <br />
            On your terms.
          </h2>
          <p>
            The same asset can express two very different views of the future.
          </p>
          <Link className="text-link" href="/docs">
            Understand yield trading <ArrowRight size={18} />
          </Link>
        </div>
        <div className="explain-cell">
          <span className="big-token">Principal</span>
          <h3>Trade Fixed Yield</h3>
          <p>
            Principal represent the principal claim at maturity. Buying
            below the redemption value can establish a fixed return in the
            vault’s accounting unit.
          </p>
          <small>Underlying and smart contract risks remain.</small>
          <Link href="/markets">Explore principal markets ↗</Link>
        </div>
        <div className="explain-cell">
          <span className="big-token yt">Yield Rights</span>
          <h3>Trade Future Yield</h3>
          <p>
            Yield Rights separate the income from the principal. Take exposure
            to variable yield for the remaining life of the market.
          </p>
          <small>Yield Rights expire at maturity and can lose its entire value.</small>
          <Link href="/trade">Explore yield markets ↗</Link>
        </div>
      </section>
      <section className="home-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">EXPLORE THE POSSIBILITIES</p>
            <h2>
              A view on rates.
              <br />A strategy to match.
            </h2>
          </div>
          <Link href="/strategies">Strategy workspace ↗</Link>
        </div>
        <div className="strategy-preview">
          <Link href="/strategies">
            <span>Hold to maturity</span>
            <h3>
              Build your
              <br />
              fixed-yield ladder.
            </h3>
            <p>Stagger maturities. Plan exposure. Model outcomes.</p>
            <ArrowUpRight />
          </Link>
          <Link href="/analytics">
            <span>Understand the trade</span>
            <h3>
              What if
              <br />
              yield changes?
            </h3>
            <p>Explore break-even rates and future-yield scenarios.</p>
            <ArrowUpRight />
          </Link>
          <Link href="/earn">
            <span>Provide liquidity</span>
            <h3>
              Find your
              <br />
              range.
            </h3>
            <p>Understand concentrated rate liquidity and fees.</p>
            <ArrowUpRight />
          </Link>
        </div>
      </section>
      <section className="home-section">
        <Calculator />
      </section>
      <section className="integration-strip">
        <div>
          <h2>
            Solana underneath.
            <br />
            Possibility ahead.
          </h2>
          <p>Real market data. Your wallet. Existing onchain infrastructure.</p>
        </div>
        <div>
          <Link href="/markets">Exponent · markets and CLMM trading</Link>
          <Link href="/trade">Jupiter · swaps</Link>
        </div>
      </section>
      <section className="faq home-section">
        <h2>
          A little clarity
          <br />
          goes a long way.
        </h2>
        <div>
          {[
            [
              "How does Biconomy relate to 7571 Works?",
              "Biconomy Nexus is an ERC-7579 smart account architecture explored in our docs. Current 7571 Works transactions use Solana; no Nexus account is deployed by this interface.",
            ],
            [
              "Do I need to create an account?",
              "No. Browse markets freely and connect a supported Solana wallet to view your balances. Signing a transaction always requires your approval.",
            ],
            [
              "Where do trades execute?",
              "Review quotes, manage liquidity, redeem and request claims inside 7571 Works. Approve transactions in your connected wallet; execution settles on Solana.",
            ],
            [
              "Is fixed yield guaranteed?",
              "No. Fixed describes the rate implied by purchase and redemption in a stated denomination. Underlying losses, contract failures, fees and asset price changes can still affect the outcome.",
            ],
            [
              "What happens at maturity?",
              "Principal becomes redeemable under the underlying vault rules. Yield Rights stop accruing future yield. Already accrued yield may require a separate claim. Redemption is not always one original input token.",
            ],
          ].map(([title, body]) => (
            <details key={title}>
              <summary>{title}</summary>
              <p>{body}</p>
            </details>
          ))}
        </div>
      </section>
      <footer>
        <div className="footer-top">
          <Link className="brand" href="/">
            <Mark />
            7571 Works
          </Link>
          <p>Trade the Next Market Move.</p>
          <div>
            <Link href="/docs">Documentation</Link>
            <Link href="/risks">Risks</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
        <p>
          7571 Works is an independent market workspace. Ecosystem names identify
          external services, not partnerships.
        </p>
        <div className="footer-wordmark" aria-hidden="true">
          7571 Works
        </div>
      </footer>
    </>
  );
}

