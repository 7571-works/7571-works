import { z } from "zod";
import type { Market } from "@/types/market";

export const triggerSchema = z.object({
  vault: z.string().min(32).max(44),
  direction: z.enum(["gte", "lte"]),
  targetPercent: z.number().finite().min(0).max(10000),
  expiresAt: z.number().int().positive(),
});
export type ApyTrigger = z.infer<typeof triggerSchema>;
export const savedTriggerSchema = z.object({
  id: z.string().uuid(),
  trigger: triggerSchema,
  side: z.enum(["Buy", "Sell"]),
  amount: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .max(40),
  createdAt: z.number(),
  status: z.enum(["active", "paused", "cancelled", "submitted", "confirmed"]),
  signature: z.string().optional(),
});
export type SavedTrigger = z.infer<typeof savedTriggerSchema>;
export function triggerState(
  trigger: ApyTrigger,
  market: Market | undefined,
  fetchedAt: string | undefined,
  now = Date.now(),
) {
  if (
    now >= trigger.expiresAt ||
    (market && market.maturityDateUnixTs * 1000 <= now)
  )
    return "Expired";
  const timestamp = Date.parse(fetchedAt || "");
  if (
    !market ||
    market.vaultAddress !== trigger.vault ||
    market.tickSpace == null ||
    market.marketStatus !== "active" ||
    !Number.isFinite(market.impliedApy) ||
    !Number.isFinite(timestamp) ||
    now - timestamp > 60000 ||
    timestamp > now + 5000
  )
    return "Feed unavailable";
  const apy = market.impliedApy! * 100;
  return (
    trigger.direction === "gte"
      ? apy >= trigger.targetPercent
      : apy <= trigger.targetPercent
  )
    ? "Ready"
    : "Waiting";
}
