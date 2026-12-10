"use client";
import { tokenLabel } from "@/lib/token-labels";
import Link from "next/link";
import { useState } from "react";
import { Activity, RotateCcw } from "lucide-react";
import { useMarkets, usePortfolio } from "@/hooks/data";
import { daysRemaining, num, fromRaw } from "@/lib/analytics";
import { modelStress, type StressInputs } from "@/lib/position-stress";
import type { Market } from "@/types/market";
import { Panel, State } from "./ui";
export function PositionStress({ initialVault, initialKind = "PT", initialAmount }: { initialVault?: string; initialKind?: "PT" | "YT"; initialAmount?: string }) {
  const q = useMarkets();
  const wallet = usePortfolio();
  const [vault, setVault] = useState(initialVault || "custom");
  const [kind, setKind] = useState<"PT" | "YT">(initialKind);
  const markets = (q.data?.markets || []).filter(m => daysRemaining(m.maturityDateUnixTs) > 0);
  const market = markets.find(m => m.vaultAddress === vault);
  const mint = kind === "PT" ? market?.ptMint : market?.ytMint;
  const balances = wallet.data?.tokens.filter(t => t.mint === mint) || [];
  const walletAmount = balances.length && balances.every(t => t.decimals === balances[0].decimals)
    ? fromRaw(balances.reduce((sum, t) => sum + BigInt(t.amount), 0n).toString(), balances[0].decimals) : undefined;
  return <div className="lab-page stress-page">
    <header className="radar-hero"><div><span className="radar-eyebrow"><Activity size={16} /> 7579 Works / SCENARIOS</span><h1>Scenario Engine</h1><p>Simulate before signing. Explore how rates, timing, liquidity and asset prices reshape an allocation.</p></div></header>
    <div className="lab-source"><label>Scenario source<select aria-label="Scenario source" value={vault} onChange={e => setVault(e.target.value)}><option value="custom">Custom scenario · example inputs</option>{markets.map(m => <option key={m.vaultAddress} value={m.vaultAddress}>{m.tokenName} · {new Date(m.maturityDateUnixTs * 1000).toLocaleDateString("en-GB", { timeZone: "UTC" })}</option>)}</select></label><label>Position type<select aria-label="Position type" value={kind} onChange={e => setKind(e.target.value as "PT" | "YT")}><option value="PT">Principal</option><option value="YT">Yield Rights</option></select></label></div>
    {q.isError && <State title="Route data unavailable" detail="Custom scenarios remain available. Market inputs are snapshots, not execution quotes." retry={() => q.refetch()} />}
    {vault !== "custom" && !market ? <State title={q.isPending ? "Loading market…" : "Market unavailable or matured"} detail="Choose an active market or a custom scenario." /> :
      <StressWorkspace key={vault + kind} market={market} kind={kind} initialAmount={vault === initialVault ? initialAmount : undefined} walletAmount={walletAmount} fetchedAt={q.data?.fetchedAt} />}
  </div>;
}
function StressWorkspace({ market, kind, initialAmount, walletAmount, fetchedAt }: { market?: Market; kind: "PT" | "YT"; initialAmount?: string; walletAmount?: string; fetchedAt?: string }) {
  const initial = () => ({
    quantity: initialAmount && /^\d+(\.\d+)?$/.test(initialAmount) && Number(initialAmount) > 0 && Number(initialAmount) <= 1e12 ? initialAmount : "1000",
    currentPrice: String(market ? (kind === "PT" ? market.ptPriceInAsset : market.ytPriceInAsset) ?? "" : kind === "PT" ? 0.98 : 0.02),
    redemption: String(market?.ptRedemptionRate ?? 1), notional: "1",
    impliedApy: String((market?.impliedApy ?? 0.1) * 100), underlyingApy: String((market?.underlyingApy ?? 0.08) * 100),
    maturityDays: String(market ? Math.max(0.001, daysRemaining(market.maturityDateUnixTs)) : 90),
    holdingDays: String(market ? Math.max(0.001, daysRemaining(market.maturityDateUnixTs)) / 2 : 45),
    rateShockPp: "0", yieldShockPp: "0", quoteUsd: "1", priceShockPercent: "0",
    recoveryLossPercent: "0", liquidityHaircutPercent: "0", tradingFeeBps: "0", yieldFeeBps: "0",
  });
  const [fields, setFields] = useState(initial);
  const [snapshot] = useState(fetchedAt);
  type Field = keyof typeof fields;
  const unit = market?.quoteAsset.ticker || "quote units";
  const parsed = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, Number(v)]));
  const input = { ...parsed, kind, impliedApy: parsed.impliedApy / 100, underlyingApy: parsed.underlyingApy / 100 } as StressInputs;
  const valid = Object.values(fields).every(v => v.trim() !== "");
  const scenario = (changes: Partial<StressInputs>) => valid ? modelStress({ ...input, ...changes }) : null;
  const result = scenario({});
  const rows = [
    { label: "No-shock reference", changes: { rateShockPp: 0, yieldShockPp: 0, priceShockPercent: 0, recoveryLossPercent: 0, liquidityHaircutPercent: 0 } },
    { label: "Your scenario", changes: {} },
    { label: "Yield squeeze", changes: { rateShockPp: 5, yieldShockPp: -input.underlyingApy * 50, priceShockPercent: -10, recoveryLossPercent: 0, liquidityHaircutPercent: 2 } },
    { label: "Severe stress", changes: { rateShockPp: 15, yieldShockPp: -input.underlyingApy * 100, priceShockPercent: -30, recoveryLossPercent: 10, liquidityHaircutPercent: 10 } },
  ].map(row => ({ ...row, result: scenario(row.changes) }));
  function field(key: Field, label: string) {
    return <label key={key}>{label}<input type="number" step="any" value={fields[key]} onChange={e => setFields(f => ({ ...f, [key]: e.target.value }))} /></label>;
  }
  function preset(severe: boolean) {
    setFields(f => ({ ...f, rateShockPp: severe ? "15" : "5", yieldShockPp: String(-Number(f.underlyingApy) * (severe ? 1 : 0.5)), priceShockPercent: severe ? "-30" : "-10", recoveryLossPercent: severe ? "10" : "0", liquidityHaircutPercent: severe ? "10" : "2" }));
  }
  function exportCsv() {
    if (!result) return;
    const data = [["Scenario", "Proceeds_quote_units", "Change_quote_units", "Proceeds_USD_assumed", "Change_USD_assumed"],
      ...rows.map(r => [r.label, r.result?.proceedsQuote ?? "", r.result?.pnlQuote ?? "", r.result?.proceedsUsd ?? "", r.result?.pnlUsd ?? ""]),
      [], ["Input", "Value"], ["kind", kind], ["quote_unit", unit], ...Object.entries(fields)];
    const csv = data.map(row => row.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "modular-position-stress.csv"; a.click(); URL.revokeObjectURL(url);
  }
  return <>
    <p className="radar-note">{market ? "Market-seeded snapshot" : "Illustrative custom inputs"}{market && snapshot ? " · " + new Date(snapshot).toLocaleString() : ""}. Changes are measured from today's entered position value, not your historical cost basis. USD results use your assumed quote-asset price.</p>
    <div className="lab-layout"><Panel title="Position parameters">
      <div className="two-col">{field("quantity", tokenLabel(kind) + " quantity")}{field("currentPrice", "Current token price / " + unit)}</div>
      {walletAmount && <button onClick={() => setFields(f => ({ ...f, quantity: walletAmount }))}>Use wallet token balance: {walletAmount} {tokenLabel(kind)}</button>}
      <p className="footnote">Wallet import includes recognized wallet token accounts only. Enter deposited Yield Rights quantity manually.</p>
      <div className="two-col">{kind === "PT" ? field("redemption", "Assumed redemption / Principal in " + unit) : field("notional", "Yield-bearing notional / Yield Rights in " + unit)}{field("quoteUsd", "Assumed USD price per " + unit)}{field("impliedApy", "Current implied APY (%)")}{field("underlyingApy", "Assumed underlying APY (%)")}{field("maturityDays", "Days until maturity")}{field("holdingDays", "Exit after days")}</div>
      <p className="footnote">USD conversion defaults to an assumption of 1, not a live price. {kind === "PT" ? (market?.ptRedemptionRate == null ? "Redemption defaults to an assumed 1; verify the vault's redemption units." : "Redemption is seeded from the market snapshot and remains editable.") : "Notional defaults to an assumed 1; verify the vault's Yield Rights accounting and exchange-rate units."}</p>
      <button onClick={() => { setFields(initial()); }}><RotateCcw size={14} /> Reset snapshot</button>
    </Panel><Panel title="Configure a shock">
      <div className="stress-presets"><button onClick={() => preset(false)}>Yield squeeze</button><button onClick={() => preset(true)}>Severe stress</button><button onClick={() => setFields(f => ({ ...f, holdingDays: f.maturityDays }))}>Hold to maturity</button></div>
      <div className="two-col">{kind === "PT" ? field("rateShockPp", "Exit implied APY shift (percentage points)") : field("yieldShockPp", "Underlying APY shift (percentage points)")}{field("priceShockPercent", "Quote asset USD price change (%)")}{field("recoveryLossPercent", "Claim / recovery loss (%)")}{field("liquidityHaircutPercent", "Early-exit liquidity haircut (%)")}{field("tradingFeeBps", "Exit trading fee (bps)")}{kind === "YT" && field("yieldFeeBps", "Yield fee (bps)")}</div>
      <p className="footnote">Presets are hypothetical shocks, not probabilities. Yield squeeze: +5pp exit APY, half underlying yield, −10% asset price, 2% exit haircut. Severe: +15pp, zero yield, −30% asset price, 10% recovery loss and 10% exit haircut. Principal uses the exit APY shock; Yield Rights uses the underlying-yield shock.</p>
      {result ? <div className="radar-summary"><div><span>Scenario value · assumed USD</span><strong>${num(result.proceedsUsd, 2)}</strong></div><div><span>Change vs current value</span><strong>{result.pnlUsd >= 0 ? "+" : ""}${num(result.pnlUsd, 2)}</strong></div><div><span>Scenario return</span><strong>{num(result.roi * 100, 2)}%</strong></div></div> : <p role="alert">Enter valid finite inputs. Exit must fall between now and maturity; percentages, fees and position sizes must be within the supported bounds.</p>}
      {result && <dl className="details"><div><dt>Current value</dt><dd>{num(result.currentQuote, 6)} {unit}</dd></div><div><dt>Scenario proceeds</dt><dd>{num(result.proceedsQuote, 6)} {unit}</dd></div><div><dt>Modeled yield accrued</dt><dd>{num(result.income, 6)} {unit}</dd></div><div><dt>Liquidity haircut + exit fee</dt><dd>{num(result.liquidityCost + result.exitFee, 6)} {unit}</dd></div><div><dt>Modeled exit token price</dt><dd>{num(result.exitPrice, 6)} {unit}</dd></div></dl>}
    </Panel></div>
    <Panel title="Scenario comparison" action={<button disabled={!result} onClick={exportCsv}>Export scenario CSV</button>}>
      <div className="table-scroll"><table><thead><tr><th>Scenario</th><th>Proceeds · {unit}</th><th>Change · {unit}</th><th>Value · assumed USD</th><th>Return · assumed USD</th></tr></thead><tbody>{rows.map(r => <tr key={r.label}><td>{r.label}</td><td>{r.result ? num(r.result.proceedsQuote, 4) : "—"}</td><td>{r.result ? num(r.result.pnlQuote, 4) : "—"}</td><td>{r.result ? "$" + num(r.result.proceedsUsd, 2) : "—"}</td><td>{r.result ? num(r.result.roi * 100, 2) + "%" : "—"}</td></tr>)}</tbody></table></div>
    </Panel>
    <Panel title="Simulation methodology"><p>{kind === "PT" ? "Principal exit value discounts the assumed redemption at the stressed implied APY over the remaining term. At maturity it uses the recovery-adjusted redemption, with no early-exit haircut or trading fee." : "Yield Rights accrue nonnegative compounded yield on the entered notional. Early-exit token value uses linear time decay from today's entered price; this is a simplifying assumption, not market pricing. At maturity Yield Rights sale value is zero and only modeled accrued yield remains."}</p><p className="footnote">Recovery loss scales the modeled claim and income. The asset-price shock converts all scenario proceeds at the assumed terminal USD rate; it does not change quote-unit proceeds. Fees default to zero and must be entered. Gas, entry costs, prior claims, emissions, path-dependent exchange rates, protocol mechanics and actual liquidity are excluded. This is scenario analysis, not an executable quote or a forecast.</p></Panel>
    {market && <div className="stress-presets"><Link className="button" href={"/trade/" + market.vaultAddress + "?kind=" + kind}>Open trading terminal ↗</Link><Link className="button" href={"/lab?market=" + market.vaultAddress}>Explore Strategy Sandbox ↗</Link></div>}
  </>;
}

