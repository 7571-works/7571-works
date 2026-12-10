import { Connection } from "@solana/web3.js";
import { retryFetch } from "./retry-fetch";
export const MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
let nextPublicRequest = 0;
async function rpcFetch(
  url: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1],
) {
  if (!process.env.SOLANA_RPC_URL) {
    const now = Date.now();
    const start = Math.max(now, nextPublicRequest);
    nextPublicRequest = start + 300;
    if (start > now)
      await new Promise((resolve) => setTimeout(resolve, start - now));
  }
  let method = "";
  try {
    method = JSON.parse(String(init?.body)).method;
  } catch {}
  // JSON-RPC uses POST for reads too. Never replay a send automatically here.
  return retryFetch(url, init, {
    attempts:
      method.startsWith("get") || method === "simulateTransaction" ? 3 : 1,
  });
}
export function serverConnection() {
  return new Connection(
    process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
    {
      commitment: "confirmed",
      disableRetryOnRateLimit: true,
      fetch: rpcFetch,
    },
  );
}
export const TOKENS = [
  {
    symbol: "SOL",
    mint: "So11111111111111111111111111111111111111112",
    decimals: 9,
  },
  {
    symbol: "USDC",
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    decimals: 6,
  },
];
