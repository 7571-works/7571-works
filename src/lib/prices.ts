import { z } from "zod";

export const priceSchema = z.object({
  price: z.number().finite().positive(),
  timestamp: z.number().finite(),
  confidence: z.number().min(0).max(1),
});
export type AssetPrice = z.infer<typeof priceSchema>;
export function acceptedPrice(
  raw: unknown,
  now = Date.now(),
): AssetPrice | null {
  const result = priceSchema.safeParse(raw);
  if (!result.success) return null;
  const p = result.data;
  return p.confidence >= 0.9 &&
    now / 1000 - p.timestamp <= 3600 &&
    p.timestamp <= now / 1000 + 60
    ? p
    : null;
}
export async function getUsdPrices(
  mints: string[],
): Promise<Record<string, AssetPrice>> {
  const unique = [...new Set(mints)]
    .filter((m) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m))
    .slice(0, 100);
  const prices: Record<string, AssetPrice> = {};
  await Promise.all(
    Array.from({ length: Math.ceil(unique.length / 25) }, async (_, index) => {
      const batch = unique.slice(index * 25, index * 25 + 25);
      const response = await fetch(
        `https://coins.llama.fi/prices/current/${batch.map((m) => `solana:${m}`).join(",")}`,
        {
          next: { revalidate: 60 },
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok) throw Error("USD price service unavailable.");
      const body = await response.json();
      for (const mint of batch) {
        const price = acceptedPrice(body.coins?.[`solana:${mint}`]);
        if (price) prices[mint] = price;
      }
    }),
  );
  return prices;
}
export function tokenUsdValue(
  amount: string,
  decimals: number,
  price?: AssetPrice,
): number | null {
  if (
    !price ||
    !/^\d+$/.test(amount) ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 18
  )
    return null;
  const value = (Number(amount) / 10 ** decimals) * price.price;
  return Number.isFinite(value) ? value : null;
}
