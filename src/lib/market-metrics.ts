import { z } from "zod";
import type { Market } from "@/types/market";
export const poolMetricsSchema = z.object({
  vault_address: z.string(),
  is_active: z.boolean(),
  sy_balance: z.number().finite().nonnegative(),
  pt_balance: z.number().finite().nonnegative(),
  yield_rates: z
    .object({
      tradingFeeApy: z.number().finite().nullable().optional(),
      tradingFeePeriodLabel: z.string().optional(),
    })
    .nullable()
    .optional(),
});
export function poolValue(
  market: Market,
  pools: z.infer<typeof poolMetricsSchema>[],
): number | null {
  const matching = pools.filter(
    (pool) => pool.vault_address === market.vaultAddress && pool.is_active,
  );
  if (
    !matching.length ||
    market.syExchangeRate == null ||
    market.ptPriceInAsset == null ||
    market.syExchangeRate <= 0 ||
    market.ptPriceInAsset < 0
  )
    return null;
  // Indexed balances are raw SY/PT; the rates express each token in quote/base units.
  const value =
    matching.reduce(
      (sum, pool) =>
        sum +
        pool.sy_balance * market.syExchangeRate! +
        pool.pt_balance * market.ptPriceInAsset!,
      0,
    ) /
    10 ** market.decimals;
  return Number.isFinite(value) ? value : null;
}
