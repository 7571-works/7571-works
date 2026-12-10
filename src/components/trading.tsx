"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import { useMarkets, usePortfolio } from "@/hooks/data";
import { pct, num, daysRemaining, fromRaw } from "@/lib/analytics";
import { Panel, Title, State, RiskNote, OnchainReference } from "./ui";
import { TokenIcon, Maturity } from "./markets";
import dynamic from "next/dynamic";
const YieldChart = dynamic(() => import("./charts").then((m) => m.YieldChart), {
  ssr: false,
  loading: () => <State title="Building market view…" />,
});
import { Calculator } from "./calculator";
import { SwapPanel } from "./swap";
import { ManagementPanel } from "./management";
export function Trading({
  id,
  initialKind = "PT",
  tool,
}: {
  tool?: "positions" | "liquidity" | "swap";
  id?: string;
  initialKind?: "PT" | "YT";
}) {
  const router = useRouter();
  const [vaultLookup, setVaultLookup] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [tradingBusy, setTradingBusy] = useState(false);
  const q = useMarkets();
  const p = usePortfolio();
  const [kind, setKind] = useState<"PT" | "YT">(initialKind);
  const [side, setSide] = useState<"Buy" | "Sell">("Buy");
  const market =
    q.data?.markets.find((m) => m.vaultAddress === id) ||
    (!id
      ? q.data?.markets.find(
          (m) => daysRemaining(m.maturityDateUnixTs) > 0 && m.tickSpace != null,
        )
      : undefined);
  useEffect(() => {
    if (!tool || (tool !== "swap" && !market && !id)) return;
    const frame = requestAnimationFrame(() => document.getElementById(tool === "swap" ? "asset-exchange" : "position-console")?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [tool, market?.vaultAddress, id]);
  return (
    <>
      <Title
        title={tool === "liquidity" ? "Liquidity Engine" : tool === "positions" ? "Position Console" : tool === "swap" ? "Asset Exchange" : "Execution Console"}
        description="Compose an operation, inspect its quote and authorize settlement with your wallet."
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const address = new PublicKey(vaultLookup.trim()).toBase58();
            setLookupError("");
            router.push("/trade/" + address);
          } catch {
            setLookupError("Enter a valid Solana vault address.");
          }
        }}
        className="filters"
      >
        <label>
          Open a vault, including matured positions
          <input
            value={vaultLookup}
            placeholder="Exponent vault address"
            onChange={(e) => setVaultLookup(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <button type="submit" disabled={!vaultLookup.trim()}>
          Open vault
        </button>
        {lookupError && <p role="alert">{lookupError}</p>}
      </form>
      <div className="terminal">
        <aside className="market-rail">
          <h2>Choose a route</h2>
          {q.isPending ? (
            <State title="Reading market routes…" />
          ) : q.isError ? (
            <State title="Discovery unavailable" retry={() => q.refetch()} />
          ) : (
            q.data?.markets.map((m) => (
              <Link
                className={
                  m.vaultAddress === market?.vaultAddress ? "active" : ""
                }
                href={"/trade/" + m.vaultAddress}
                key={m.vaultAddress}
              >
                <span>
                  <TokenIcon
                    mint={m.underlyingAsset.mint}
                    name={m.tokenName}
                    className="inline-token"
                  />{" "}
                  {m.tokenName}
                  <small>
                    {new Date(m.maturityDateUnixTs * 1000).toLocaleDateString(
                      "en-GB",
                      { day: "numeric", month: "short", timeZone: "UTC" },
                    )}
                  </small>
                </span>
                <b>
                  {daysRemaining(m.maturityDateUnixTs)
                    ? pct(m.impliedApy)
                    : "Matured"}
                </b>
              </Link>
            ))
          )}
        </aside>
        <div className="terminal-center">
          {market ? (
            <>
              <Panel>
                <div className="market-heading">
                  <TokenIcon
                    mint={market.underlyingAsset.mint}
                    name={market.tokenName}
                  />
                  <div>
                    <h2>
                      {market.tokenName}{" "}
                      <span className="muted">
                        / {market.quoteAsset.ticker}
                      </span>
                    </h2>
                    <p>Exponent · {market.platformName}</p>
                  </div>
                  <span className="badge">
                    {daysRemaining(market.maturityDateUnixTs)
                      ? market.marketStatus
                      : "Matured"}
                  </span>
                </div>
                <div className="market-stats">
                  <div>
                    <span>Implied APY</span>
                    <strong>
                      {daysRemaining(market.maturityDateUnixTs)
                        ? pct(market.impliedApy)
                        : "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Underlying APY</span>
                    <strong>{pct(market.underlyingApy)}</strong>
                  </div>
                  <div>
                    <span>Maturity</span>
                    <Maturity market={market} />
                  </div>
                </div>
                <YieldChart vault={market.vaultAddress} />
              </Panel>
              <Panel title="Route fundamentals">
                <dl className="details">
                  <div>
                    <dt>Principal price / quote asset</dt>
                    <dd>
                      {num(market.ptPriceInAsset, 6)} {market.quoteAsset.ticker}
                    </dd>
                  </div>
                  <div>
                    <dt>Yield Rights price / quote asset</dt>
                    <dd>
                      {num(market.ytPriceInAsset, 6)} {market.quoteAsset.ticker}
                    </dd>
                  </div>
                  <div>
                    <dt>SY exchange rate</dt>
                    <dd>{num(market.syExchangeRate, 8)}</dd>
                  </div>
                  <div>
                    <dt>Principal redemption rate</dt>
                    <dd>
                      {market.ptRedemptionRate == null
                        ? "Not provided"
                        : num(market.ptRedemptionRate, 8)}
                    </dd>
                  </div>
                  <div>
                    <dt>Negative underlying yield possible</dt>
                    <dd>
                      {market.canHaveNegativeYield
                        ? "Yes"
                        : "Provider indicates no"}
                    </dd>
                  </div>
                </dl>
                <OnchainReference value={market.vaultAddress}>
                  Inspect vault onchain
                </OnchainReference>
                <p className="footnote">
                  Source: Exponent API. Spot prices are indicative, not
                  executable quotes. No order book or liquidity depth is
                  inferred from price history.
                </p>
              </Panel>
              <Panel title="Account asset balances">
                {p.data ? (
                  <>
                    {p.data.tokens
                      .filter((t) =>
                        [
                          market.ptMint,
                          market.ytMint,
                          market.underlyingAsset.mint,
                        ].includes(t.mint),
                      )
                      .map((t) => (
                        <div className="balance-row" key={t.account}>
                          <span>
                            {t.mint === market.ptMint
                              ? "Principal"
                              : t.mint === market.ytMint
                                ? "Yield Rights"
                                : market.tokenName}
                          </span>
                          <span>{fromRaw(t.amount, t.decimals)}</span>
                        </div>
                      ))}
                    <Link href="/portfolio">
                      View all wallet and deposited positions ↗
                    </Link>
                  </>
                ) : (
                  <State
                    title="Connect your wallet to view positions"
                    detail="Includes token balances; deposited Yield Rights and LP positions are in Portfolio."
                  />
                )}
              </Panel>
            </>
          ) : (
            <State
              title={id ? "Vault position management" : "Choose a market route"}
              detail={
                id
                  ? "This vault is outside active market discovery. Connect your wallet to load its onchain balances, check maturity, and manage existing positions. The vault is verified before any transaction is constructed."
                  : "Choose a listed market or open an Exponent vault by address."
              }
            />
          )}
          <Link
            className="button full"
            href={market ? `/lab?market=${market.vaultAddress}` : "/lab"}
          >
            Model this trade in Strategy Sandbox ↗
          </Link>
          <Link
            className="button full"
            href={
              market ? `/rollover?market=${market.vaultAddress}` : "/rollover"
            }
          >
            Roll this Principal into another market ↗
          </Link>
          <Link
            className="button full"
            href={
              market ? `/triggers?market=${market.vaultAddress}` : "/triggers"
            }
          >
            Set an APY trigger order ↗
          </Link>
          <Link className="button full" href={market ? "/stress?market=" + market.vaultAddress + "&kind=" + kind : "/stress"}>Stress test this position ↗</Link>
          <Link className="button full" href={market ? "/liquidity?market=" + market.vaultAddress : "/liquidity"}>Inspect this market in Liquidity Observatory ↗</Link>
          <Calculator />
        </div>
        <div className="terminal-right">
          {market && (
            <SwapPanel
              key={`${market.vaultAddress}:${kind}:${side}`}
              yieldTrade={{ market, kind, side }}
              onBusy={setTradingBusy}
              controls={
                <>
                  <div className="tabs small">
                    {(["PT", "YT"] as const).map((t) => (
                      <button
                        key={t}
                        disabled={tradingBusy}
                        onClick={() => setKind(t)}
                        className={kind === t ? "active" : ""}
                      >
                        {t === "PT" ? "Principal" : "Yield Rights"}
                      </button>
                    ))}
                  </div>
                  <div className="tabs small">
                    {(["Buy", "Sell"] as const).map((t) => (
                      <button
                        key={t}
                        disabled={tradingBusy}
                        onClick={() => setSide(t)}
                        className={side === t ? "active" : ""}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </>
              }
            />
          )}
          {(market || (id && !q.isPending)) && (
            <div id="position-console" className="execution-anchor"><ManagementPanel
              initialOperation={tool === "liquidity" ? "deposit" : undefined}
              key={market?.vaultAddress || id}
              market={market || { vaultAddress: id! }}
            /></div>
          )}
          <div id="asset-exchange" className="execution-anchor"><SwapPanel /></div>
          <RiskNote />
        </div>
      </div>
    </>
  );
}

