"use client";
import { useState, type FormEvent } from "react";
import { Panel, Title } from "./ui";
import { moduleNames } from "@/lib/smart-account";
type Snapshot = {address:string;chain:string;block:string;deployed:boolean;accountId?:string|null;capabilities?:Array<boolean|null>};
export function SmartAccounts() {
  const [address,setAddress]=useState("");
  const [chain,setChain]=useState("8453");
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function inspect(event:FormEvent) {
    event.preventDefault();setBusy(true);setError("");setSnapshot(null);
    try { const r=await fetch(`/api/smart-account?${new URLSearchParams({address:address.trim(),chain})}`);const data=await r.json();if(!r.ok) throw new Error(data.error);setSnapshot(data); }
    catch(e) {setError(e instanceof Error ? e.message : "Account inspection is unavailable.");}
    finally {setBusy(false);}
  }
  return <div className="accounts-page">
    <Title title="Smart Account Studio" description="Inspect modular account capabilities. Read ERC-7579 interfaces directly from the network, including deployed Biconomy Nexus accounts."/>
    <Panel title="Read an account"><form onSubmit={inspect} className="account-form">
      <label>Network<select value={chain} disabled={busy} onChange={e=>setChain(e.target.value)}><option value="8453">Base</option><option value="1">Ethereum</option><option value="42161">Arbitrum</option></select></label>
      <label>Smart account address<input required placeholder="0x…" value={address} disabled={busy} onChange={e=>setAddress(e.target.value)} autoComplete="off" spellCheck={false}/></label>
      <button className="primary" disabled={busy}>{busy ? "Reading onchain interfaces…" : "Inspect account"}</button>
    </form><p className="footnote">Public, read-only inspection. No wallet signature is required. Your existing Solana wallet remains separate from this EVM account.</p></Panel>
    {error && <p role="alert">{error}</p>}
    {snapshot && <Panel title={snapshot.deployed ? "Account capability snapshot" : "No deployed code found"}><p className="account-address">{snapshot.address}</p><p className="footnote">{snapshot.chain} · Block {snapshot.block}</p>
      {!snapshot.deployed ? <p>This address has no deployed account code on the selected network. Check the address and chain; an undeployed counterfactual account will also appear here.</p> : <>
      <p>Self-reported account ID: <code>{snapshot.accountId || "Unavailable"}</code></p>
      <div className="capability-grid">{["Single execution","Batch execution",...moduleNames].map((name,i)=><div key={name}><span>{name}</span><strong>{snapshot.capabilities?.[i] === true ? "Supported" : snapshot.capabilities?.[i] === false ? "Not supported" : "Unknown"}</strong></div>)}</div>
      <p className="footnote">Unknown means the call failed or the interface was unavailable. Support does not mean a module is installed. Self-reported responses do not certify an implementation or prove it is Biconomy Nexus.</p></>}
    </Panel>}
    <div className="account-reference-grid">{[
      ["biconomy.jpeg","Biconomy Nexus","A modular account architecture built around ERC-7579. Inspect a deployed Nexus address above to read its declared capabilities."],
      ["rhinestone.png","Composable modules","Validators authorize operations. Executors initiate calls. Hooks surround execution. Fallback handlers extend interfaces."],
      ["safe.png","Shared interfaces","ERC-7579 provides a common language across account implementations. Capabilities depend on each deployed account."],
    ].map(([file,title,body])=><Panel key={title}><img className="account-logo" src={`/ecosystem/${file}`} alt={`${title} official logo`} width={32} height={32}/><h2>{title}</h2><p>{body}</p></Panel>)}</div>
    <p className="footnote">This workspace inspects interfaces; it does not deploy accounts, install modules, create smart sessions or sponsor gas. Market execution continues through the existing Solana routes.</p>
  </div>;
}
