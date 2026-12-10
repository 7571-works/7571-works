import { checkRateLimit } from "@/lib/rate-limit";
import { createPublicClient, http } from "viem";
import { mainnet, base, arbitrum } from "viem/chains";
import { accountAbi, capability, moduleNames, parseAccountQuery } from "@/lib/smart-account";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { checkRateLimit(request, 20); } catch { return Response.json({error:"Too many inspections. Try again in a minute."},{status:429}); }
  let query;
  try { query = parseAccountQuery(new URL(request.url).searchParams); }
  catch { return Response.json({error:"Enter a valid EVM address and select a supported network."},{status:400}); }
  const chain = [mainnet,base,arbitrum].find(c => c.id === query.chain)!;
  const client = createPublicClient({chain,transport:http(undefined,{timeout:8000,retryCount:0})});
  try {
    const blockNumber = await client.getBlockNumber();
    const code = await client.getCode({address:query.address,blockNumber});
    if (!code || code === "0x") return Response.json({address:query.address,chain:chain.name,block:blockNumber.toString(),deployed:false});
    const read = {address:query.address,abi:accountAbi,blockNumber};
    const [identity, ...results] = await Promise.allSettled([
      client.readContract({...read,functionName:"accountId"}),
      client.readContract({...read,functionName:"supportsExecutionMode",args:[`0x${"00".repeat(32)}`]}),
      client.readContract({...read,functionName:"supportsExecutionMode",args:[`0x01${"00".repeat(31)}`]}),
      ...moduleNames.map((_,i) => client.readContract({...read,functionName:"supportsModule",args:[BigInt(i+1)]})),
    ]);
    return Response.json({address:query.address,chain:chain.name,block:blockNumber.toString(),deployed:true,accountId:identity.status === "fulfilled" ? identity.value : null,capabilities:results.map(capability)});
  } catch { return Response.json({error:"The network could not return an account snapshot. Please try again."},{status:502}); }
}
