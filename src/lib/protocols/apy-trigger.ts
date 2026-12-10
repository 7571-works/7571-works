import { triggerSchema, triggerState } from "@/lib/apy-trigger";
import { getMarkets } from "./exponent";

export async function assertApyTrigger(raw: unknown) {
  const trigger = triggerSchema.parse(raw);
  if (Date.now() >= trigger.expiresAt) throw Error("APY trigger expired.");
  const feed = await getMarkets();
  const market = feed.markets.find((m) => m.vaultAddress === trigger.vault);
  const state = triggerState(trigger, market, feed.fetchedAt);
  if (state !== "Ready")
    throw Error(`APY trigger is not ready: ${state}. Refresh your orders.`);
  return { impliedApy: market!.impliedApy, fetchedAt: feed.fetchedAt };
}
