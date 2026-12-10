import { z } from "zod";
import { exponentFetch } from "./protocols/exponent";

const finite = z.number().finite();
export const ytAccountingSchema = z.object({
  vaultAddress: z.string(),
  decimals: z.number().int().min(0).max(18),
  balanceLamports: finite,
  avgCostBasis: finite,
  totalRealizedPnlLamports: finite,
  claimedInterestUsd: finite,
  claimedEmissionsUsd: finite,
  coreBalance: finite,
  orderbookOpen: finite,
  orderbookFilled: finite,
});
export type YtAccounting = z.infer<typeof ytAccountingSchema>;
export async function getYtAccounting(wallet: string): Promise<YtAccounting[]> {
  return z
    .array(ytAccountingSchema)
    .parse(await exponentFetch(`/positions/yt/user/${wallet}`, 30));
}
