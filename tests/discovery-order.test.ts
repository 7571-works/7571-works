import test from "node:test";
import assert from "node:assert/strict";
import { discoveryRank } from "../src/lib/discovery-order";
test("shuffled discovery remains stable across refetches and filtering",()=>{
 const ids=Array.from({length:30},(_,i)=>`route-${i}`);
 const order=(values:string[],seed:number)=>[...values].sort((a,b)=>discoveryRank(a,seed)-discoveryRank(b,seed));
 const first=order(ids,123);
 assert.deepEqual(order([...ids].reverse(),123),first);
 assert.deepEqual(order(ids.slice(0,12),123),first.filter(x=>ids.slice(0,12).includes(x)));
 assert.notDeepEqual(order(ids,456),first);
 assert.equal(new Set(first).size,ids.length);
});
