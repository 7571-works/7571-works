"use client";
import Link from "next/link";
import { useState } from "react";
import { Radar, Star, RefreshCw, ArrowUpRight } from "lucide-react";
import { fetchJson, useLocal, useMarkets } from "@/hooks/data";
import { daysRemaining, fromRaw, pct, toRaw } from "@/lib/analytics";
import { radarMarkets } from "@/lib/yield-radar";
import { TOKENS } from "@/lib/solana";
import type { ZapPlan } from "@/lib/zap";
import type { Market } from "@/types/market";
import { State, RiskNote } from "./ui";

type Check = { plan?: ZapPlan; error?: string; busy?: boolean };
export function YieldRadar() {
  const query = useMarkets();
  const [saved, setSaved] = useLocal<string[]>("works-7571-watchlist", []);
  const [search, setSearch] = useState("");
  const [denomination, setDenomination] = useState("");
  const [maxDays, setMaxDays] = useState(36500);
  const [savedOnly, setSavedOnly] = useState(false);
  const [sort, setSort] = useState<"yield" | "maturity">("yield");
  const [amount, setAmount] = useState("100");
  const [inputMint, setInputMint] = useState(TOKENS[1].mint);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const markets = query.data?.markets || [];
  const rows = radarMarkets(markets, {
    search,
    denomination,
    maxDays,
    savedOnly,
    saved,
    sort,
  });
  const input = TOKENS.find((t) => t.mint === inputMint)!;
  async function check(market: Market) {
    setChecks((c) => ({ ...c, [market.vaultAddress]: { busy: true } }));
    try {
      const plan = await fetchJson<ZapPlan>("/api/zap/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vault: market.vaultAddress,
          kind: "PT",
          amount,
          inputMint,
          slippageBps: 50,
        }),
      });
      setChecks((c) => ({ ...c, [market.vaultAddress]: { plan } }));
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Quote unavailable. Retry later.";
      const detail = /ExchangeRateChangeTooLarge|exchange.rate change/i.test(
        message,
      )
        ? "The vault’s exchange-rate safeguard blocked this quote. Try another market."
        : /simulation failed|InstructionError|Program log:/i.test(message) ||
            message.length > 240
          ? "This market could not produce a valid quote for this size. Try a smaller amount or another market."
          : message;
      setChecks((c) => ({
        ...c,
        [market.vaultAddress]: {
          error: detail,
        },
      }));
    }
  }
  async function scan(targets: Market[]) {
    try {
      toRaw(amount, input.decimals);
    } catch {
      setError("Enter a positive amount with valid token precision.");
      return;
    }
    setError("");
    setScanning(true);
    try {
      for (let i = 0; i < targets.length; i += 2)
        await Promise.all(targets.slice(i, i + 2).map(check));
    } finally {
      setScanning(false);
    }
  }
  return (
    <div className="radar-page">
      <header className="radar-hero">
        <div>
          <span className="radar-eyebrow">
            <Radar size={16} /> 7571 Works / DISCOVERY
          </span>
          <h1>Route Discovery</h1>
          <p>
            Discover your next allocation. Compare rates, filter maturities and inspect size before execution.
          </p>
        </div>
        <button disabled={query.isFetching} onClick={() => query.refetch()}>
          <RefreshCw size={15} /> Refresh markets
        </button>
      </header>
      <div className="radar-summary">
        <div>
          <span>Matching markets</span>
          <strong>{rows.length}</strong>
        </div>
        <div>
          <span>Saved markets</span>
          <strong>{saved.length}</strong>
        </div>
        <div>
          <span>Market snapshot</span>
          <strong>
            {query.data
              ? new Date(query.data.fetchedAt).toLocaleTimeString()
              : "Loading…"}
          </strong>
        </div>
      </div>
      <section className="panel radar-controls" aria-label="Radar filters">
        <label>
          Search markets
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Asset or protocol"
          />
        </label>
        <label>
          Yield denomination
          <select
            value={denomination}
            onChange={(e) => setDenomination(e.target.value)}
          >
            <option value="">All denominations</option>
            {Array.from(new Set(markets.map((m) => m.quoteAsset.ticker)))
              .sort()
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
        </label>
        <label>
          Maturity horizon
          <select
            value={maxDays}
            onChange={(e) => setMaxDays(Number(e.target.value))}
          >
            <option value={36500}>Any maturity</option>
            <option value={30}>Within 30 days</option>
            <option value={90}>Within 90 days</option>
            <option value={180}>Within 180 days</option>
          </select>
        </label>
        <label>
          Rank by
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "yield" | "maturity")}
          >
            <option value="yield">Highest implied APY</option>
            <option value="maturity">Nearest maturity</option>
          </select>
        </label>
        <button
          aria-pressed={savedOnly}
          onClick={() => setSavedOnly(!savedOnly)}
        >
          <Star size={15} /> {savedOnly ? "Saved only" : "Show saved"}
        </button>
      </section>
      <section className="panel radar-scan">
        <div>
          <h2>Check your size</h2>
          <p>
            Read-only Principal quotes for up to the first six matching markets. No
            wallet required.
          </p>
        </div>
        <label>
          Deposit amount
          <input
            inputMode="decimal"
            value={amount}
            disabled={scanning}
            onChange={(e) => {
              setAmount(e.target.value);
              setChecks({});
            }}
          />
        </label>
        <label>
          Funding token
          <select
            value={inputMint}
            disabled={scanning}
            onChange={(e) => {
              setInputMint(e.target.value);
              setChecks({});
            }}
          >
            {TOKENS.slice(0, 2).map((t) => (
              <option key={t.mint} value={t.mint}>
                {t.symbol}
              </option>
            ))}
          </select>
        </label>
        <button
          className="primary"
          disabled={scanning || !rows.length}
          onClick={() => scan(rows.slice(0, 6))}
        >
          <Radar size={16} /> {scanning ? "Checking routes…" : "Scan top 6"}
        </button>
      </section>
      {error && <p role="alert">{error}</p>}
      <p className="radar-note">
        Rankings use indexed implied APY in each market’s quote asset, not USD
        returns or a guarantee. Different denominations carry different asset
        risks. Size checks use 0.5% slippage per leg; routes and prices can
        change. Trading requires a fresh quote and wallet approval.
      </p>
      {query.isPending ? (
        <State title="Scanning yield markets…" />
      ) : query.isError ? (
        <State
          title="Route data unavailable"
          detail={query.error.message}
          retry={() => query.refetch()}
        />
      ) : !rows.length ? (
        <State
          title="No routes match these parameters"
          detail="Try a wider maturity horizon or clear your filters."
        />
      ) : (
        <div className="radar-grid">
          {rows.map((m, i) => {
            const result = checks[m.vaultAddress];
            const plan = result?.plan;
            return (
              <article className="panel radar-card" key={m.vaultAddress}>
                <div className="radar-card-head">
                  <span>
                    #{i + 1} · {m.platformName}
                  </span>
                  <button
                    aria-label={`${saved.includes(m.vaultAddress) ? "Unsave" : "Save"} ${m.tokenName}`}
                    aria-pressed={saved.includes(m.vaultAddress)}
                    onClick={() =>
                      setSaved((s) =>
                        s.includes(m.vaultAddress)
                          ? s.filter((v) => v !== m.vaultAddress)
                          : [...s, m.vaultAddress],
                      )
                    }
                  >
                    <Star
                      size={17}
                      fill={
                        saved.includes(m.vaultAddress) ? "currentColor" : "none"
                      }
                    />
                  </button>
                </div>
                <h2>{m.tokenName}</h2>
                <div className="radar-apy">
                  {pct(m.impliedApy)}
                  <span>implied APY · {m.quoteAsset.ticker}</span>
                </div>
                <div className="radar-maturity">
                  <span>
                    {Math.ceil(daysRemaining(m.maturityDateUnixTs))} days to
                    maturity
                  </span>
                  <span>
                    {new Date(m.maturityDateUnixTs * 1000).toLocaleDateString()}
                  </span>
                </div>
                <div className="radar-check" aria-live="polite">
                  {result?.busy ? (
                    "Checking funding and Principal routes…"
                  ) : result?.error ? (
                    <>
                      <strong>Quote unavailable</strong>
                      <p>{result.error}</p>
                    </>
                  ) : plan ? (
                    <>
                      <strong>
                        {fromRaw(plan.expectedOutput, plan.outputDecimals)} Principal
                        estimated
                      </strong>
                      <p>
                        Minimum Principal:{" "}
                        {fromRaw(plan.minimumOutput, plan.outputDecimals)} ·
                        funding {plan.amount} {plan.input.symbol}
                      </p>
                      <p>
                        {plan.swapRequired
                          ? `Swap → ${plan.settlement.symbol} → Principal`
                          : `${plan.settlement.symbol} → Principal`}{" "}
                        · {new Date(plan.fetchedAt).toLocaleTimeString()}
                      </p>
                      <small>
                        Indicative quote. Funding conversion costs affect
                        returns; network fees are additional.
                      </small>
                    </>
                  ) : (
                    "Size not checked yet."
                  )}
                </div>
                <div className="radar-card-actions">
                  <button disabled={scanning} onClick={() => scan([m])}>
                    Check size
                  </button>
                  <Link href={`/zap?market=${m.vaultAddress}`}>
                    Zap <ArrowUpRight size={14} />
                  </Link>
                  <Link href={`/lab?market=${m.vaultAddress}`}>Strategy Sandbox</Link>
                  <Link href={`/trade/${m.vaultAddress}`}>Trade</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <RiskNote />
    </div>
  );
}

