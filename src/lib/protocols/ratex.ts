import type { Capability } from "@/types/market";
export const ratexCapabilities: Capability[] = [
  {
    operation: "Leveraged yield",
    mode: "external",
    reason:
      "RateX quotes, margin accounts and liquidation parameters are not integrated. Execute and manage positions on RateX.",
    url: "https://app.rate-x.io",
  },
];
export const kaminoCapabilities: Capability[] = [
  {
    operation: "PT collateral and borrowing",
    mode: "external",
    reason:
      "Collateral eligibility, borrow caps and health checks require the official Kamino interface.",
    url: "https://app.kamino.finance",
  },
];
