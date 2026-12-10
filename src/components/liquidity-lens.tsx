"use client";
import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import { useMarkets } from "@/hooks/data";
import { daysRemaining, num, pct } from "@/lib/analytics";
import { poolShare, poolCoverage } from "@/lib/liquidity-lens";
import { Panel, State } from "./ui";
export function LiquidityLens({ initialVault }: { initialVault?: string }) {
  const q = useMarkets();
  const [search, setSearch] = useState("");
  const [quote, setQuote] = useState("");
  const [amount, setAmount] = useState("1000");
  const [sort, setSort] = useState("pool");
  const [active, setActive] = useState(true);
  const all = q.data?.markets || [];
  const selected = all.find(m => m.vaultAddress === initialVault);
  const unit = quote || selected?.quoteAsset.mint || "all";
  const assets = [...new Map(all.map(m => [m.quoteAsset.mint, m.quoteAsset])).values()];
  const amountValid = amount.trim() !== "" && Number.isFinite(Number(amount)) && Number(amount) > 0 && Number(amount) <= 1e12;
  const rows = all.filter(m => (unit === "all" || m.quoteAsset.mint === unit) && (!active || daysRemaining(m.maturityDateUnixTs) > 0) && (m.tokenName + " " + m.platformName + " " + m.vaultAddress).toLowerCase().includes(search.toLowerCase()))
    .sort((a,b) => sort === "maturity" ? a.maturityDateUnixTs - b.maturityDateUnixTs : sort === "name" ? a.tokenName.localeCompare(b.tokenName) : a.quoteAsset.mint.localeCompare(b.quoteAsset.mint) || (b.clmmValueQuote ?? -1) - (a.clmmValueQuote ?? -1));
  return <div className="lab-page stress-page">
    <header className="radar-hero"><div><span className="radar-eyebrow"><Search size={16} /> 7579 Works / MARKET LIQUIDITY</span><h1>Liquidity Observatory</h1><p>Inspect the liquidity layer. Compare route depth and size each operation with current pool data.</p></div><button disabled={q.isFetching} onClick={() => q.refetch()}>{q.isFetching ? "Refreshing…" : "Refresh liquidity"}</button></header>
    <p className="radar-note">Indexed CLMM value estimates Principal and SY pool balances at current rates. It excludes orderbook and legacy liquidity and is not executable depth, available exit capacity, or a slippage estimate.</p>
    <Panel title="Inspect route liquidity">
      <div className="two-col">
        <label>Search markets<input aria-label="Lens search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Asset, protocol or vault address" /></label>
        <label>Quote asset<select aria-label="Lens quote asset" value={unit} onChange={e => setQuote(e.target.value || "all")}><option value="all">All quote assets</option><option value="" disabled>Select quote asset</option>{assets.map(a => <option key={a.mint} value={a.mint}>{a.ticker} · {a.mint.slice(0,6)}…</option>)}</select></label>
        <label>Planned trade value in each row's quote asset<input aria-label="Planned trade value" type="number" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label>Sort markets<select aria-label="Lens sort" value={sort} onChange={e => setSort(e.target.value)}><option value="pool">Pool value (within quote asset)</option><option value="maturity">Nearest maturity</option><option value="name">Asset name</option></select></label>
      </div>
      <label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Active maturities only</label>
      {!amountValid && <p role="alert">Enter a trade value greater than zero and at most 1 trillion.</p>}
      <p className="footnote">The same entered number is applied in each row's quote currency. Filter to one quote asset for comparable values; SOL and USDC amounts are not dollar-normalized. Ratios are sizing context, not a trade recommendation.</p>
    </Panel>
    {q.isPending ? <State title="Loading liquidity…" /> : q.isError ? <State title="Liquidity feed unavailable" detail="Refresh to retry. No liquidity is inferred for missing data." retry={() => q.refetch()} /> : <>
      <p className="radar-note">{rows.length} markets · Source: {q.data?.source || "Exponent"} · Fetched {q.data?.fetchedAt ? new Date(q.data.fetchedAt).toLocaleString() : "unknown"}. Fetch time is not the underlying pool update time.</p>
      {!rows.length ? <State title="No markets match" detail="Change your filters or refresh the market feed." /> : <Panel title="Liquidity comparison"><div className="table-scroll"><table><thead><tr><th>Market / quote</th><th>Indexed CLMM value</th><th>Market size</th><th>Pool / market size</th><th>Trade / pool value</th><th>LP fee APY</th><th>Review</th></tr></thead><tbody>{rows.map(m => {
        const share = amountValid ? poolShare(Number(amount), m.clmmValueQuote) : null;
        const coverage = poolCoverage(m.clmmValueQuote, m.totalMarketSize);
        return <tr key={m.vaultAddress}><td><strong>{m.tokenName}</strong><br />{m.quoteAsset.ticker} · {m.platformName}<br /><small>{new Date(m.maturityDateUnixTs * 1000).toLocaleDateString("en-GB", {timeZone:"UTC"})}</small></td>
          <td>{m.clmmValueQuote == null ? "Unavailable" : num(m.clmmValueQuote, 2) + " " + m.quoteAsset.ticker}</td>
          <td>{m.totalMarketSize == null ? "Unavailable" : num(m.totalMarketSize, 2) + " " + m.quoteAsset.ticker}</td>
          <td>{coverage == null ? "—" : num(coverage, 2) + "%"}</td>
          <td>{share == null ? "Unavailable" : num(share, 3) + "%"}{share != null && share >= 10 && <small className="muted"><br />Large relative to indexed pool</small>}</td>
          <td title={m.lpFeePeriod || "Historical fee APY, not a forecast"}>{pct(m.lpFeeApy)}</td>
          <td><Link href={"/trade/" + m.vaultAddress}>Get a quote ↗</Link><br /><Link href={"/stress?market=" + m.vaultAddress}>Stress test ↗</Link></td></tr>;
      })}</tbody></table></div></Panel>}
    </>}
    <Panel title="Interpret liquidity signals"><p>Market size measures outstanding exposure; it is not pool liquidity. Pool / market size compares two indexed values and is not a redemption coverage guarantee. A zero pool value is distinct from unavailable data.</p><p className="footnote">Concentrated liquidity can sit outside the active price range. Trade / pool value does not predict price impact or how much can be sold. A value of 10% or more is highlighted only as a size comparison. Open the trading terminal for a fresh quote and review fees, minimum received and execution conditions before approving a transaction. This page does not submit trades.</p></Panel>
  </div>;
}

