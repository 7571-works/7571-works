import { z } from "zod";
const number = z.number().finite().nullable().optional();
const asset = z.object({
  mint: z.string(),
  name: z.string(),
  ticker: z.string(),
  decimals: z.number().int().min(0).max(18),
});
export const marketSchema = z.object({
  vaultAddress: z.string(),
  underlyingAsset: asset,
  quoteAsset: asset,
  ptMint: z.string(),
  ytMint: z.string(),
  syMint: z.string(),
  baseTokenMint: z.string(),
  tokenName: z.string(),
  decimals: z.number().int().min(0).max(18),
  maturityDateUnixTs: z.number(),
  startDateUnixTs: number,
  marketStatus: z.string(),
  tickSpace: number,
  impliedApy: number,
  underlyingApy: number,
  ptPriceInAsset: number,
  ytPriceInAsset: number,
  totalMarketSize: number,
  syExchangeRate: number,
  ptRedemptionRate: number,
  canHaveNegativeYield: z.boolean().optional(),
  platformName: z.string(),
  categories: z.array(z.string()).optional(),
  yieldExposure: number,
  clmmValueQuote: number,
  lpFeeApy: number,
  lpFeePeriod: z.string().optional(),
});
export type Market = z.infer<typeof marketSchema>;
export type MarketResponse = {
  markets: Market[];
  fetchedAt: string;
  source: string;
  rejected: number;
};
export type Capability = {
  operation: string;
  mode: "read" | "wallet" | "external" | "unavailable";
  reason: string;
  url?: string;
};
