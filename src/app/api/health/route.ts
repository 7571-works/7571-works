import { getMarkets } from "@/lib/protocols/exponent";
import { serverConnection, MAINNET_GENESIS } from "@/lib/solana";

export async function GET() {
  const checks = await Promise.allSettled([
    getMarkets().then((data) => {
      if (!data.markets.length) throw Error("Empty markets");
      return data.markets.length;
    }),
    serverConnection()
      .getGenesisHash()
      .then((hash) => {
        if (hash !== MAINNET_GENESIS) throw Error("Wrong network");
        return true;
      }),
  ]);
  const healthy =
    checks.every((c) => c.status === "fulfilled") &&
    (process.env.ORDER_SIGNING_SECRET?.length || 0) >= 32;
  if (!healthy) console.error(JSON.stringify({ event: "health_degraded", markets: checks[0].status, solana: checks[1].status, at: new Date().toISOString() }));
  return Response.json(
    {
      status: healthy ? "ok" : "degraded",
      checkedAt: new Date().toISOString(),
      services: {
        markets: checks[0].status === "fulfilled",
        solana: checks[1].status === "fulfilled",
        execution: (process.env.ORDER_SIGNING_SECRET?.length || 0) >= 32,
      },
    },
    {
      status: healthy ? 200 : 503,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
      },
    },
  );
}
