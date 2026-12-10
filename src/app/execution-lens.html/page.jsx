"use client";
import { useState } from "react";

const word=n=>BigInt(n).toString(16).padStart(64,'0');
function decode(input){
 const raw=input.trim().toLowerCase();
 if(!/^0xe9ae5c53(?:[0-9a-f]{2})+$/.test(raw)||raw.length>262146)throw Error('Expected execute(bytes32,bytes) calldata.');
 const args=raw.slice(10);
 function take(s,p,n){if(!Number.isSafeInteger(p)||p<0||n<0||p+n>s.length)throw Error('Truncated or invalid encoding.');return s.slice(p,p+n)}
 function num(s,p){const n=BigInt('0x'+take(s,p,64));if(n>131072n)throw Error('Length or offset exceeds input limit.');return Number(n)}
 const mode=take(args,0,64),kind=mode.slice(0,2),behavior=mode.slice(2,4);
 if(!['00','01'].includes(kind)||!['00','01'].includes(behavior)||!/^0+$/.test(mode.slice(4)))throw Error('Supported modes are standard single and batch calls with default or try execution.');
 if(num(args,64)!==64)throw Error('Invalid outer offset.');
 const payload=take(args,192,num(args,128)*2),calls=[];
 function add(target,value,data){let detail=data.length?'Selector  0x'+data.slice(0,8):'Empty calldata';
 if(data.length===136&&['095ea7b3','a9059cbb'].includes(data.slice(0,8))&&/^0{24}/.test(data.slice(8))){
 const approval=data.startsWith('095ea7b3'),amount=BigInt('0x'+data.slice(72));
 detail=(approval?'Approve spender':'Transfer to')+'  0x'+data.slice(32,72)+'\nAmount  '+(approval&&amount===2n**256n-1n?'Unlimited (uint256 max)':amount.toString());}
 calls.push('#'+(calls.length+1)+'  0x'+target+'\nNative value (wei)  '+BigInt('0x'+value)+'\n'+detail)}
 if(kind==='00'){add(take(payload,0,40),take(payload,40,64),payload.slice(104))}
 else{if(num(payload,0)!==32)throw Error('Invalid array offset.');const count=num(payload,64);if(count>256)throw Error('Maximum 256 calls per batch.');
 let next=count*64;for(let i=0;i<count;i++){const offset=num(payload,128+i*64)*2;if(offset!==next)throw Error('Invalid batch tuple offset.');const p=128+offset,addr=take(payload,p,64);if(!addr.startsWith('0'.repeat(24))||num(payload,p+128)!==96)throw Error('Invalid call tuple.');const len=num(payload,p+192);add(addr.slice(24),take(payload,p+64,64),take(payload,p+256,len*2));next+=256+Math.ceil(len/32)*64;}if(payload.length!==128+next)throw Error('Invalid batch length.');}
 return (kind==='00'?'Single':'Batch')+' · '+calls.length+' call(s) · '+(behavior==='00'?'Revert on failure':'Try execution')+'\n\n'+calls.join('\n\n');}

function exampleBatch(){const approval='095ea7b3'+word(34)+word(1000),first=word(17)+word(0)+word(96)+word(68)+approval.padEnd(192,'0'),second=word(51)+word(100)+word(96)+word(0),batch=word(32)+word(2)+word(64)+word(64+first.length/2)+first+second;return '0xe9ae5c53'+'01'.padEnd(64,'0')+word(64)+word(batch.length/2)+batch;}

export default function ExecutionLens() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState("");
  function inspect(value) {
    try { setResult(decode(value)); }
    catch (error) { setResult(error.message); }
  }
  const [summary, ...calls] = result.split("\n\n");
  return <div className="terminal">
    <header className="page-title"><h1>Execution Lens</h1><p>Inspect the calls inside an ERC-7579 execution before signing.</p></header>
    <div className="panel">
      <div className="panel-head"><h2><label htmlFor="execution-data">Execute calldata</label></h2></div>
      <textarea id="execution-data" rows={4} maxLength={262146} spellCheck={false} autoCapitalize="none" placeholder="0xe9ae5c53…" value={input}
        style={{width:"100%",boxSizing:"border-box",resize:"vertical",background:"var(--bg)",color:"var(--text)",border:"1px solid var(--line)",padding:12,font:"inherit"}}
        onChange={event => { setInput(event.target.value); setResult(""); }} />
      <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:12}}>
        <button className="primary" onClick={() => inspect(input)}>Decode calls</button>
        <button onClick={() => { const value = exampleBatch(); setInput(value); inspect(value); }}>Try example batch</button>
      </div>
    </div>
    <section className="panel" aria-live="polite"><h2>Decoded calls</h2>
      <p>{summary || "Paste calldata or load the example batch to inspect its calls."}</p>
      {calls.map((call, index) => <pre key={index} style={{margin:0,padding:"12px 0",borderTop:"1px solid var(--line)",font:"inherit",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{call}</pre>)}
    </section>
  </div>;
}
