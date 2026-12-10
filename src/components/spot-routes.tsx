"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/hooks/data";
import { discoveryRank } from "@/lib/discovery-order";
import { TokenIcon } from "./token-icon";
import { SwapPanel } from "./swap";
import { Title, State } from "./ui";
type Asset = {mint:string;symbol:string;decimals:number};
function useRouteAssets() {
  return useQuery({queryKey:["swap-tokens"],queryFn:()=>fetchJson<{tokens:Asset[]}>("/api/swap/tokens"),staleTime:60000});
}
export function SpotRoutes({seed,search}:{seed:number;search:string}) {
  const q=useRouteAssets();
  const assets=(q.data?.tokens || []).filter(t=>t.symbol!=="USDC" && `${t.symbol} USDC ${t.mint}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>discoveryRank(a.mint,seed)-discoveryRank(b.mint,seed)||a.mint.localeCompare(b.mint));
  return <section aria-label="Asset swap markets">
    <div className="panel-head"><h2>Asset swap markets</h2><span className="muted">Jupiter · quotes on demand</span></div>
    <p className="footnote">Explore spot routes alongside fixed-term markets. Available execution depends on a fresh Jupiter quote.</p>
    {q.isPending ? <State title="Reading asset routes…"/> : q.isError ? <State title="Asset routes unavailable" retry={()=>q.refetch()}/> : !assets.length ? <State title="No asset routes match your search"/> : <div className="discovery-grid">{assets.map(t=><article className="discovery-card" key={t.mint}>
      <div className="discovery-card-heading"><TokenIcon name={t.symbol} mint={t.mint} className="discovery-token"/><div className="discovery-card-identity"><h2>{t.symbol} / USDC</h2><span className="discovery-maturity">Spot · Solana</span></div></div>
      <div className="discovery-card-body"><p className="muted">Route between USDC and {t.symbol}. Review price, fees and minimum received before signing.</p><div className="two-col"><Link className="button" href={`/swap?asset=${t.mint}`}>Buy {t.symbol}</Link><Link className="button" href={`/swap?asset=${t.mint}&side=sell`}>Sell {t.symbol}</Link></div></div>
    </article>)}</div>}
  </section>;
}
export function SpotTrading({mint,sell}:{mint?:string;sell:boolean}) {
  const q=useRouteAssets();
  const asset=q.data?.tokens.find(t=>t.mint===mint);
  const usdc=q.data?.tokens.find(t=>t.symbol==="USDC");
  return <><Title title="Asset Route" description="Compose a spot operation through Jupiter. Get a fresh quote and authorize settlement from your Solana wallet."/>
  {q.isPending ? <State title="Reading route assets…"/> : q.isError ? <State title="Route assets unavailable" retry={()=>q.refetch()}/> : !asset || !usdc || asset.mint===usdc.mint ? <State title="Choose an available asset route" detail="Open an asset swap market from the Markets page."/> : <div style={{maxWidth:640,margin:"0 auto"}}><SwapPanel key={`${mint}-${sell}`} lockedSwap={{input:sell?asset:usdc,output:sell?usdc:asset}} controls={<p>{sell?asset.symbol:"USDC"} → {sell?"USDC":asset.symbol}</p>}/></div>}
  <Link href="/markets">Back to market routes</Link></>;
}
