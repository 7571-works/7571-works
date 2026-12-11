"use client";
import Link from "next/link";
import { useState } from "react";
import { useMarkets, useLocal } from "@/hooks/data";

function timestamp(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
}
function calendar(markets,hours) {
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//7579 Works//Maturities//EN"];
  const now=timestamp(Date.now());
  for(const m of markets){
    const title=(m.tokenName+" maturity ("+m.platformName+")").replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/[,;]/g,"\\$&");
    lines.push("BEGIN:VEVENT","UID:"+m.vaultAddress+"@7579works.xyz","DTSTAMP:"+now,"DTSTART:"+timestamp(m.maturityDateUnixTs*1000),"SUMMARY:"+title,
      "URL:https://7579works.xyz/markets/"+encodeURIComponent(m.vaultAddress),"BEGIN:VALARM","TRIGGER:-PT"+hours+"H","ACTION:DISPLAY","DESCRIPTION:"+title,"END:VALARM","END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(line=>{
    let folded="",bytes=0;
    for(const char of line){
      const size=encodeURIComponent(char).replace(/%../g,"x").length;
      if(bytes+size>75){folded+="\r\n ";bytes=1;}
      folded+=char;bytes+=size;
    }
    return folded;
  }).join("\r\n")+"\r\n";
}
export default function MaturityCalendar(){
  const feed=useMarkets();
  const [stars]=useLocal("pendra-watchlist",[]);
  const [watchOnly,setWatchOnly]=useState(false);
  const [hours,setHours]=useState("24");
  const upcoming=(feed.data?.markets||[]).filter(m=>m.maturityDateUnixTs*1000>Date.now() && (!watchOnly||stars.includes(m.vaultAddress))).sort((a,b)=>a.maturityDateUnixTs-b.maturityDateUnixTs);
  function download(){
    const url=URL.createObjectURL(new Blob([calendar(upcoming,hours)],{type:"text/calendar;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;link.download="7579-maturities.ics";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  return <div className="terminal">
    <header className="page-title"><h1>Maturity Calendar</h1><p>Track upcoming market expiries in UTC and export reminders to your calendar.</p></header>
    <section className="panel"><div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:16}}>
      <label><input type="checkbox" checked={watchOnly} onChange={e=>setWatchOnly(e.target.checked)} /> Watchlist only</label>
      <label>Remind me <select value={hours} onChange={e=>setHours(e.target.value)}><option value="1">1 hour before</option><option value="24">1 day before</option><option value="168">1 week before</option></select></label>
      <button className="primary" disabled={!upcoming.length} onClick={download}>Export calendar (.ics)</button>
    </div></section>
    <section className="panel"><h2>Upcoming maturities</h2>
      {feed.isPending?<p>Loading markets…</p>:feed.isError&&!feed.data?<p>Market feed unavailable. <button onClick={()=>feed.refetch()}>Retry</button></p>:!upcoming.length?<p>{watchOnly?"No upcoming maturities in your watchlist.":"No upcoming maturities in the market feed."}</p>:
      upcoming.map(m=><div key={m.vaultAddress} style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",gap:12,padding:"12px 0",borderTop:"1px solid var(--line)"}}>
        <Link href={"/markets/"+m.vaultAddress}>{m.tokenName} · {m.platformName}</Link>
        <time>{new Date(m.maturityDateUnixTs*1000).toISOString().slice(0,16).replace("T"," ")} UTC</time></div>)}
    </section></div>;
}