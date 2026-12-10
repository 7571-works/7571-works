import { serverConnection, MAINNET_GENESIS } from "@/lib/solana";
import { apiError } from "@/lib/http";
export async function GET() {
  try {
    const c = serverConnection();
    const [genesis, slot] = await Promise.all([
      c.getGenesisHash(),
      c.getSlot(),
    ]);
    if (genesis !== MAINNET_GENESIS)
      throw Error("RPC is not Solana mainnet-beta.");
    return Response.json({
      network: "mainnet-beta",
      slot,
      fetchedAt: new Date().toISOString(),
      jupiterConfigured: !!process.env.ORDER_SIGNING_SECRET,
    });
  } catch (e) {
    return apiError(e);
  }
}
