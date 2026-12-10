import test from "node:test";
import assert from "node:assert/strict";
import { parseAccountQuery, capability } from "../src/lib/smart-account";
test("account inspection accepts only valid addresses on allowlisted networks",()=>{
 const address="0x0000000000000000000000000000000000000001";
 assert.equal(parseAccountQuery(new URLSearchParams({address,chain:"8453"})).chain,8453);
 for(const chain of ["0","137","NaN","https://internal"]) assert.throws(()=>parseAccountQuery(new URLSearchParams({address,chain})));
 assert.throws(()=>parseAccountQuery(new URLSearchParams({address:"not-an-address",chain:"1"})));
});
test("failed reads remain unknown rather than unsupported",()=>{
 assert.equal(capability({status:"rejected",reason:new Error("RPC down")}),null);
 assert.equal(capability({status:"fulfilled",value:false}),false);
 assert.equal(capability({status:"fulfilled",value:true}),true);
 assert.equal(capability({status:"fulfilled",value:"true"}),null);
});
