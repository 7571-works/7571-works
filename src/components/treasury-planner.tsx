"use client";
import Link from "next/link";
import { useState } from "react";
import { Wallet } from "lucide-react";
import { useMarkets } from "@/hooks/data";
import { num, daysRemaining } from "@/lib/analytics";
import { planTreasury } from "@/lib/treasury-planner";
import { Panel, State } from "./ui";
const defaults = [
  {name:"Short-term allocation",percent:"25",apy:"5",days:"30"},
  {name:"Medium-term allocation",percent:"25",apy:"6",days:"90"},
  {name:"Long-term allocation",percent:"25",apy:"7",days:"180"},
];
export function TreasuryPlanner() {
  const q=useMarkets();
  const [budget,setBudget]=useState("100000");
  const [spend,setSpend]=useState("5000");
  const [horizon,setHorizon]=useState("12");
  const [unit,setUnit]=useState("USDC");
  const [buckets,setBuckets]=useState(defaults);
  const nonempty=[budget,spend,horizon,...buckets.flatMap(b=>[b.percent,b.apy,b.days])].every(v=>v.trim()!=="");
  const plan=nonempty ? planTreasury(Number(budget),Number(spend),Number(horizon),buckets.map(b=>({...b,percent:Number(b.percent),apy:Number(b.apy)/100,days:Number(b.days)}))) : null;
  const markets=(q.data?.markets || []).filter(m=>m.quoteAsset.ticker===unit && daysRemaining(m.maturityDateUnixTs)>0 && m.impliedApy != null);
  function change(index:number,key:keyof typeof defaults[number],value:string) { setBuckets(rows=>rows.map((b,i)=>i===index?{...b,[key]:value}:b)); }
  function exportCsv() {
    if(!plan) return;
    const rows: (string|number)[][]=[["Modular Capital Studio","Illustrative scenario"],["Quote unit",unit],["Budget",budget],["Monthly spending",spend],["Horizon months",horizon],["Initial cash",plan.cash],[],["Allocation","Percent","APY percent","Days","Principal","Modeled maturity proceeds"],...plan.allocations.map(b=>[b.name,b.percent,b.apy*100,b.days,b.principal,b.proceeds]),[],["Month","Maturity inflow","Spending","Cash balance"],...plan.schedule.map(s=>[s.month,s.inflow,s.spend,s.balance])];
    const csv=rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));const a=document.createElement("a");a.href=url;a.download="modular-treasury-plan.csv";a.click();URL.revokeObjectURL(url);
  }
  return <div className="lab-page stress-page">
    <header className="radar-hero"><div><span className="radar-eyebrow"><Wallet size={16}/> 7571 Works / CAPITAL PLANNING</span><h1>Capital Studio</h1><p>Compose a capital policy. Set allocation boundaries, keep reserves available and map each settlement window.</p></div></header>
    <Panel title="Capital parameters"><div className="two-col">
      <label>Planning asset<select aria-label="Planning asset" value={unit} onChange={e=>{setUnit(e.target.value);setBuckets(defaults);}}><option>USDC</option><option>SOL</option></select></label>
      <label>Total treasury budget<input aria-label="Total treasury budget" type="number" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <label>Monthly operating spend<input aria-label="Monthly operating spend" type="number" value={spend} onChange={e=>setSpend(e.target.value)}/></label>
      <label>Planning horizon (months)<input aria-label="Planning horizon" type="number" min="1" max="36" value={horizon} onChange={e=>setHorizon(e.target.value)}/></label>
    </div><p className="footnote">All amounts are in {unit}, with no USD conversion. Inputs are illustrative and editable. Unallocated budget stays in cash at zero yield. Changing the planning asset resets allocation assumptions; budget and spending retain their entered numbers.</p></Panel>
    <Panel title="Compose allocation blocks" action={<button onClick={()=>setBuckets(defaults)}>Reset allocations</button>}>
      <p className="radar-note">Allocate up to 100%. Seed assumptions from a market snapshot or enter your own annual rate and maturity.</p>
      {buckets.map((b,i)=><fieldset key={i} className="panel"><legend>Allocation {i+1}</legend><div className="two-col">
        <label>Allocation name<input aria-label={"Allocation name "+(i+1)} value={b.name} onChange={e=>change(i,"name",e.target.value)} maxLength={80}/></label>
        <label>Market snapshot<select aria-label={"Market snapshot "+(i+1)} value="" onChange={e=>{const m=markets.find(m=>m.vaultAddress===e.target.value);if(m)setBuckets(rows=>rows.map((row,index)=>index===i?{...row,name:m.tokenName+" Principal",apy:String((m.impliedApy ?? 0)*100),days:String(Math.max(1,Math.ceil(daysRemaining(m.maturityDateUnixTs))))}:row));}}><option value="">Choose a snapshot (optional)</option>{markets.map(m=><option key={m.vaultAddress} value={m.vaultAddress}>{m.tokenName} · {new Date(m.maturityDateUnixTs*1000).toLocaleDateString("en-GB",{timeZone:"UTC"})}</option>)}</select></label>
        <label>Budget allocation (%)<input aria-label={"Allocation percent "+(i+1)} type="number" value={b.percent} onChange={e=>change(i,"percent",e.target.value)}/></label>
        <label>Assumed annual APY (%)<input aria-label={"Allocation APY "+(i+1)} type="number" value={b.apy} onChange={e=>change(i,"apy",e.target.value)}/></label>
        <label>Days to maturity<input aria-label={"Allocation days "+(i+1)} type="number" value={b.days} onChange={e=>change(i,"days",e.target.value)}/></label>
      </div></fieldset>)}
      {q.isError && <p className="footnote">Market snapshots unavailable. Custom planning remains available.</p>}
      <p className="footnote">Snapshot rates remain editable and do not refresh your plan automatically. The model applies each rate to its entire allocation until maturity; actual Principal execution depends on quotes, redemption terms and fees.</p>
    </Panel>
    {!plan ? <State title="Check your treasury inputs" detail="Use a positive budget, nonnegative spending, 1–36 whole months, total allocations at most 100%, maturities of 1–3650 days, and APYs above −100% and at most 1000%."/> : <>
      <div className="radar-summary"><div><span>Cash reserve · {unit}</span><strong>{num(plan.cash,2)}</strong></div><div><span>Allocated · {unit}</span><strong>{num(plan.allocated,2)}</strong></div><div><span>Cash-only runway</span><strong>{plan.runway==null?"No spending":num(plan.runway,1)+" months"}</strong></div><div><span>First modeled cash shortfall</span><strong>{plan.firstGap ? "Month "+plan.firstGap : "None in horizon"}</strong></div></div>
      <Panel title="Settlement projections"><div className="table-scroll"><table><thead><tr><th>Allocation</th><th>Principal · {unit}</th><th>Days</th><th>Modeled gain · {unit}</th><th>Proceeds · {unit}</th></tr></thead><tbody>{plan.allocations.map((b,i)=><tr key={i}><td>{b.name}</td><td>{num(b.principal,2)}</td><td>{b.days}</td><td>{num(b.gain,2)}</td><td>{num(b.proceeds,2)}</td></tr>)}</tbody></table></div></Panel>
      <Panel title="Capital timeline" action={<button onClick={exportCsv}>Export treasury CSV</button>}><div className="table-scroll"><table><thead><tr><th>Month</th><th>Maturity inflows · {unit}</th><th>Operating spend · {unit}</th><th>Ending cash · {unit}</th></tr></thead><tbody>{plan.schedule.map(s=><tr key={s.month}><td>{s.month}</td><td>{num(s.inflow,2)}</td><td>{num(s.spend,2)}</td><td>{num(s.balance,2)}{s.balance < -1e-8 ? " · Shortfall" : ""}</td></tr>)}</tbody></table></div><p className="footnote">Principal still allocated beyond the horizon: {num(plan.lockedAtEnd,2)} {unit}. Negative cash represents an unfunded shortfall, not available borrowing.</p></Panel>
    </>}
    <Panel title="Model architecture"><p>Proceeds = principal × (1 + annual APY)^(days / 365). Each planning month is 30 days. Maturities within a month arrive before that month's spending; this can hide cash gaps earlier within the month. Cash-only runway excludes maturity inflows.</p><p className="footnote">No automatic reinvestment or trading. No early exits, fees, taxes, price changes, defaults or variable-rate paths are modeled. Amounts shown are scenario estimates, not promised returns or wallet balances. Review individual quotes before funding an allocation.</p></Panel>
    <div className="stress-presets"><Link className="button" href="/income-ladder">Build an Allocation Matrix ↗</Link><Link className="button" href="/liquidity">Inspect Liquidity Observatory ↗</Link><Link className="button" href="/zap">Open Capital Composer ↗</Link></div>
  </div>;
}

