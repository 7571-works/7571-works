import { SpotTrading, SmartAccounts, TreasuryPlanner, LiquidityLens, PositionStress, ApyTriggers, MarketExplorer, IncomeLadder, RolloverEngine, YieldRadar, YieldLab, ZapPage, Trading, PortfolioPage, Analytics, Strategies, SettingsPage, Docs } from "@/components/workspaces";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
const pageTitles: Record<string, string> = {
  swap: "Asset Route",
  accounts: "Smart Account Studio",
  treasury: "Capital Studio",
  liquidity: "Liquidity Observatory",
  stress: "Scenario Engine",
  triggers: "Execution Rules",
  zap: "Capital Composer",
  lab: "Strategy Sandbox",
  radar: "Route Discovery",
  rollover: "Maturity Relay",
  "income-ladder": "Allocation Matrix",
  markets: "Market Routes",
  trade: "Execution & Swaps",
  earn: "Liquidity Routes",
  watchlist: "Watchlist",
  portfolio: "Portfolio",
  activity: "Wallet Activity",
  rates: "Rate Observatory",
  analytics: "Market Analytics",
  strategies: "Strategy Library",
  settings: "Settings",
  docs: "Documentation",
  risks: "Risks",
  privacy: "Privacy",
  terms: "Terms",
};
export async function generateMetadata({
  params,
}: {
  params: Promise<{ path: string[] }>;
}): Promise<Metadata> {
  const { path } = await params;
  return { title: pageTitles[path[0]] || "7571 Works" };
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{
    tool?: string;
    asset?: string;
    side?: string;
    kind?: string;
    market?: string;
    amount?: string;
    funding?: string;
    from?: string;
  }>;
}) {
  const { path } = await params;
  const [route, id] = path;
  const { tool: requestedTool, asset, side, kind, market: labMarket, amount, funding, from } = await searchParams;
  const tool = requestedTool === "positions" || requestedTool === "liquidity" || requestedTool === "swap" ? requestedTool : undefined;
  const initialKind = kind === "YT" ? "YT" : "PT";
  if (path.length > 2) notFound();
  if (id && !["markets", "trade", "portfolio"].includes(route)) notFound();
  switch (route) {
    case "swap": return <SpotTrading mint={asset} sell={side === "sell"} />;
    case "accounts": return <SmartAccounts />;
    case "treasury":
      return <TreasuryPlanner />;
    case "liquidity":
      return <LiquidityLens initialVault={labMarket} />;
    case "stress":
      return <PositionStress initialVault={labMarket} initialKind={initialKind} initialAmount={amount} />;
    case "triggers":
      return <ApyTriggers initialVault={labMarket} />;
    case "income-ladder":
      return <IncomeLadder />;
    case "rollover":
      return <RolloverEngine initialSource={labMarket} />;
    case "radar":
      return <YieldRadar />;
    case "lab":
      return <YieldLab key={labMarket || "custom"} initialVault={labMarket} />;
    case "zap":
      return (
        <ZapPage
          initialVault={labMarket}
          initialAmount={amount}
          initialFunding={funding}
          fromLadder={from === "ladder"}
        />
      );
    case "markets":
      return id ? (
        <Trading key={id + initialKind} id={id} initialKind={initialKind} />
      ) : (
        <MarketExplorer key="markets" />
      );
    case "trade":
      return (
        <Trading
          key={(id || "") + initialKind + (tool || "")}
          tool={tool}
          id={id}
          initialKind={initialKind}
        />
      );
    case "earn":
      return <MarketExplorer key="earn" earn />;
    case "watchlist":
      return <MarketExplorer key="watchlist" watchlist />;
    case "portfolio":
      return <PortfolioPage position={id} />;
    case "activity":
      return <PortfolioPage activity />;
    case "rates":
      return <Analytics rates />;
    case "analytics":
      return <Analytics />;
    case "strategies":
      return <Strategies />;
    case "settings":
      return <SettingsPage />;
    case "docs":
    case "risks":
    case "privacy":
    case "terms":
      return <Docs kind={route} />;
    default:
      notFound();
  }
}

