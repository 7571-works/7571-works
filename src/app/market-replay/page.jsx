"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMarkets } from "@/hooks/data";

const key = "7579-market-replay-v1";
function compare(saved, markets) {
  const baseline = new Map(saved.map(row => [row.id, row]));
  return markets.map(m => {
    const previous = baseline.get(m.vaultAddress);
    const current = m.impliedApy;
    const move = Number.isFinite(current) && Number.isFinite(previous?.rate) ? (current - previous.rate) * 10000 : null;
    return { market:m, previous, move };
  }).sort((a,b) => (Math.abs(b.move ?? 0) || 0) - (Math.abs(a.move ?? 0) || 0));
}
const percent = value => Number.isFinite(value) ? (value * 100).toFixed(2) + "%" : "Unavailable";

export default function MarketReplay() {
  const feed = useMarkets();
  const [snapshot, setSnapshot] = useState(null);
  const [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (value && Number.isFinite(value.at) && Array.isArray(value.rows) && value.rows.every(r => typeof r?.id === "string")) setSnapshot(value);
    } catch { setNotice("Saved snapshot could not be loaded."); }
    setReady(true);
  }, []);
  const markets = feed.data?.markets || [];
  function capture() {
    const next = {at:Date.now(), rows:markets.map(m => ({id:m.vaultAddress,rate:m.impliedApy ?? null}))};
    try {localStorage.setItem(key,JSON.stringify(next)); setNotice("Snapshot saved on this device.");}
    catch {setNotice("Snapshot available for this session only.");}
    setSnapshot(next);
  }
  const rows = snapshot ? compare(snapshot.rows, markets) : [];
  return <div className="terminal"><header className="page-title"><h1>Market Replay</h1><p>Save the current implied APYs, then compare the next market reading against your snapshot.</p></header>
    <section className="panel"><h2>Market snapshot</h2>
      <p>{snapshot ? "Captured "+new Date(snapshot.at).toLocaleString()+" · "+snapshot.rows.length+" markets" : "Your first snapshot sets the baseline on this device."}</p>
      <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
        <button className="primary" disabled={!ready || !markets.length || feed.isFetching || feed.isError} onClick={capture}>{snapshot ? "Replace snapshot" : "Save snapshot"}</button>
        <button disabled={feed.isFetching} onClick={()=>feed.refetch()}>{feed.isFetching?"Refreshing…":"Refresh markets"}</button>
      </div><p role="status">{notice}</p>
    </section>
    <section className="panel"><h2>Rate movement</h2>
      {feed.isError && <p role="alert">Market refresh failed. Any displayed rates are from the last available reading.</p>}
      {!snapshot ? <p>Save a snapshot to start tracking changes.</p> : !rows.length ? <p>{feed.isPending?"Loading market readings…":"No current market readings available."}</p> :
      <><p>Largest absolute move first. 100 basis points equal one percentage point.</p>
      {rows.map(({market,previous,move})=><div key={market.vaultAddress} style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"baseline",gap:8,padding:"12px 0",borderTop:"1px solid var(--line)"}}>
        <Link href={"/markets/"+market.vaultAddress}>{market.tokenName} · {market.platformName}</Link>
        <span>{previous ? percent(previous.rate)+" → " : ""}{percent(market.impliedApy)} · {move===null ? previous?"No comparable rate":"New since snapshot" : (move>0?"+":"")+move.toFixed(1)+" bp"}</span>
      </div>)}</>}
    </section></div>;
}