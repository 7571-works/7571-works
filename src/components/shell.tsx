"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ChartNoAxesCombined,
  ArrowLeftRight,
  Layers,
  ChartSpline,
  Wallet,
  History,
  Star,
  BookOpen,
  Settings,
  Menu,
  X,
  ChevronDown,
  Search,
  Grid2X2,
  Newspaper,
  Zap,
  FlaskConical,
  Radar,
  Repeat2,
  Layers3,
  Crosshair,
} from "lucide-react";
const WalletButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false, loading: () => <button>Connect wallet</button> },
);
export { WalletButton };
export function Mark() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M23 4 7 13v18l9 5V18l16-9-9-5Z" fill="currentColor"/><path d="m25 44 16-9V17l-9-5v18l-16 9 9 5Z" fill="currentColor"/><path d="m19 21 5-3 5 3v6l-5 3-5-3v-6Z" fill="#8ce7f5"/></svg>
  );
}
const nav = [
  ["Smart Accounts", "/accounts", Layers],
  ["Capital Studio", "/treasury", Wallet],
  ["Liquidity Observatory", "/liquidity", Search],
  ["Scenario Engine", "/stress", FlaskConical],
  ["Execution Rules", "/triggers", Crosshair],
  ["Markets", "/markets", ChartNoAxesCombined],
  ["Capital Composer", "/zap", Zap],
  ["Allocation Matrix", "/income-ladder", Layers3],
  ["Maturity Relay", "/rollover", Repeat2],
  ["Route Discovery", "/radar", Radar],
  ["Strategy Sandbox", "/lab", FlaskConical],
  ["Position Console", "/trade?tool=positions#position-console", Layers],
  ["Liquidity Engine", "/trade?tool=liquidity#position-console", Layers3],
  ["Asset Exchange", "/trade?tool=swap#asset-exchange", ArrowLeftRight],
  ["Trade", "/trade", ArrowLeftRight],
  ["Earn", "/earn", Layers],
  ["Strategies", "/strategies", ChartSpline],
  ["Rates", "/rates", ChartSpline],
  ["Analytics", "/analytics", ChartNoAxesCombined],
  ["Portfolio", "/portfolio", Wallet],
  ["Activity", "/activity", History],
  ["Watchlist", "/watchlist", Star],
  ["Docs", "/docs", BookOpen],
  ["Settings", "/settings", Settings],
] as const;
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState({ left: 16, top: 62 });
  useLayoutEffect(() => {
    if (!open) return;
    const positionMenu = () => {
      const trigger = moreButton.current?.getClientRects().length
        ? moreButton.current
        : mobileButton.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const width = Math.min(240, window.innerWidth - 32);
      setMenuPosition({
        left: Math.max(16, Math.min(rect.left, window.innerWidth - width - 16)),
        top: rect.bottom + 12,
      });
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      const trigger = moreButton.current?.getClientRects().length
        ? moreButton.current
        : mobileButton.current;
      trigger?.focus();
    };
    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    window.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
      window.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);
  const discovery = ["/", "/markets", "/watchlist", "/earn"].includes(path);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar pendle-topbar">
        <Link
          className="brand"
          href="/"
          aria-label="7579 Works home"
          title="7579 Works"
        >
          <Mark />
        </Link>
        <form className="tensor-global-search" action="/markets" onSubmit={(event)=>{if(discovery){event.preventDefault();const value=String(new FormData(event.currentTarget).get("q")||"");window.dispatchEvent(new CustomEvent("market-search",{detail:value}));document.getElementById("market-search")?.focus();}}}>
          <Search size={18}/><input name="q" aria-label="Search market or address" placeholder="Search market / address" autoComplete="off"/>
        </form>
        <nav className="tensor-desktop-nav" aria-label="Main navigation"><Link href="/markets" aria-current={discovery?"page":undefined}>MARKETS</Link><Link href="/trade" aria-current={path.startsWith("/trade")||path==="/swap"?"page":undefined}>TRADE</Link><Link href="/portfolio" aria-current={path.startsWith("/portfolio")?"page":undefined}>PORTFOLIO</Link></nav>
        <div className="top-actions">
          <button ref={mobileButton} className="tensor-menu-button" aria-expanded={open} aria-controls="all-navigation" aria-label={open ? "Close menu" : "Open menu"} onClick={()=>setOpen(!open)}>{open?<X size={22}/>:<Menu size={22}/>}</button>
          <div className="tensor-wallet"><WalletButton><Wallet size={19}/><span className="tensor-wallet-accessible">Wallet</span><span className="tensor-wallet-label" aria-hidden="true">CONNECT</span></WalletButton></div>
        </div>
      </header>
      {open && (
        <>
          <button
            className="navigation-dismiss"
            aria-label="Dismiss navigation"
            onClick={() => setOpen(false)}
          />
          <nav
            id="all-navigation"
            className="pendle-menu"
            style={menuPosition}
            aria-label="All navigation"
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
          >
            {nav.map(([name, href, Icon]) => (
              <Link
                key={href}
                href={href}
                className={path === href ? "active" : ""}
                onClick={() => setOpen(false)}
              >
                <Icon size={15} strokeWidth={1.5} />
                {name}
              </Link>
            ))}
          </nav>
        </>
      )}
      <main
        id="main"
        className={"workspace " + (discovery ? "discovery-workspace" : "")}
      >
        {children}
      </main>
      <footer className="discovery-footer">
        <Link href="/docs">Docs</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/risks">Risks</Link>
        <a
          href="https://x.com/7579works"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="7579 Works on X (opens in a new tab)"
        >
          X
        </a>
        <span>7579 Works</span>
      </footer>
    </>
  );
}

