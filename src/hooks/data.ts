"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { MarketResponse } from "@/types/market";
import type { YtAccounting } from "@/lib/portfolio-insights";
export async function fetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const r = await fetch(url, {
    ...init,
    signal: init?.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(!init.method || init.method.toUpperCase() === "GET" ? 25000 : 90000)])
      : AbortSignal.timeout(!init?.method || init.method.toUpperCase() === "GET" ? 25000 : 90000),
  });
  const body = await r.json().catch(() => {
    throw Error(
      `Service temporarily unavailable (HTTP ${r.status}). Please retry.`,
    );
  });
  if (!r.ok) throw Error(body.error || "Request failed");
  return body;
}
export function useMarkets() {
  return useQuery({
    queryKey: ["markets"],
    queryFn: ({ signal }) => fetchJson<MarketResponse>("/api/markets", { signal }),
    retry: 2,
    retryDelay: attempt => Math.min(1000 * 2 ** attempt, 5000),
    refetchOnReconnect: "always",
    retryOnMount: true,
    gcTime: 30 * 60 * 1000,
    staleTime: 15000,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
  });
}
export type Portfolio = {
  wallet: string;
  sol: number | null;
  tokens: {
    account: string;
    mint: string;
    amount: string;
    decimals: number;
    usdValue?: number | null;
  }[];
  valuation?: {
    knownUsd: number | null;
    solUsd: number | null;
    unpricedAccounts: number;
    source: string;
    scope: string;
    oldestPriceTimestamp?: number | null;
  };
  ytAccounting?: YtAccounting[] | null;
  history:
    | {
        signature: string;
        err: unknown;
        blockTime: number | null;
        confirmationStatus: string;
      }[]
    | null;
  lp: Record<string, unknown>[] | null;
  yt: Record<string, unknown>[] | null;
  errors: string[];
  fetchedAt: string;
};
export function usePortfolio() {
  const { publicKey } = useWallet();
  return useQuery({
    queryKey: ["portfolio", publicKey?.toBase58()],
    queryFn: ({ signal }) =>
      fetchJson<Portfolio>("/api/portfolio?wallet=" + publicKey!.toBase58(), { signal }),
    enabled: !!publicKey,
    staleTime: 30000,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
  });
}
export function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          key === "works-7571-watchlist" &&
          Array.isArray(parsed) &&
          parsed.every((x) => typeof x === "string")
        )
          setValue(parsed as T);
        else if (
          key === "works-7571-slippage" &&
          [10, 50, 100, 300].includes(parsed)
        )
          setValue(parsed as T);
        else if (key === "works-7571-theme" && ["dark", "light"].includes(parsed))
          setValue(parsed as T);
      }
    } catch {}
    setLoaded(true);
  }, [key]);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {}
  }, [key, value, loaded]);
  return [value, setValue] as const;
}

