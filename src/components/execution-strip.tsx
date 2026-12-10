import Link from "next/link";
import { Zap, Repeat2, Layers3, SlidersHorizontal, Droplets, ArrowLeftRight, ArrowUpRight } from "lucide-react";
const tools = [
  { name: "Capital Composer", detail: "Fund → enter a position", href: "/zap", icon: Zap },
  { name: "Maturity Relay", detail: "Exit → reallocate proceeds", href: "/rollover", icon: Repeat2 },
  { name: "Allocation Matrix", detail: "Allocate across maturities", href: "/income-ladder", icon: Layers3 },
  { name: "Position Console", detail: "Split · merge · redeem", href: "/trade?tool=positions#position-console", icon: SlidersHorizontal },
  { name: "Liquidity Engine", detail: "Deposit · withdraw · claim", href: "/trade?tool=liquidity#position-console", icon: Droplets },
  { name: "Asset Exchange", detail: "Quote → swap assets", href: "/trade?tool=swap#asset-exchange", icon: ArrowLeftRight },
];
export function ExecutionStrip() {
  return <nav className="execution-strip" aria-label="Execution workspaces">
    {tools.map(({ name, detail, href, icon: Icon }) => <Link key={name} href={href}>
      <Icon size={15} strokeWidth={1.35} aria-hidden="true" />
      <span><strong>{name}</strong><small>{detail}</small></span>
      <ArrowUpRight className="execution-strip-arrow" size={12} aria-hidden="true" />
    </Link>)}
  </nav>;
}
