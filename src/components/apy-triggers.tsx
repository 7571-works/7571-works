"use client";
import { useEffect, useState } from "react";
import { Crosshair, RefreshCw } from "lucide-react";
import { useMarkets } from "@/hooks/data";
import { pct, toRaw } from "@/lib/analytics";
import {
  savedTriggerSchema,
  triggerState,
  type SavedTrigger,
} from "@/lib/apy-trigger";
import { SwapPanel } from "./swap";
import { State, OnchainReference } from "./ui";
import { TokenIcon } from "./markets";

const STORAGE = "works-7571-apy-triggers-v1";
export function ApyTriggers({ initialVault }: { initialVault?: string }) {
  const query = useMarkets();
  const [orders, setOrders] = useState<SavedTrigger[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [vault, setVault] = useState(initialVault || "");
  const [side, setSide] = useState<"Buy" | "Sell">("Buy");
  const [direction, setDirection] = useState<"gte" | "lte">("gte");
  const [target, setTarget] = useState("10");
  const [amount, setAmount] = useState("100");
  const [hours, setHours] = useState(24);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const read = () => {
      try {
        const raw: unknown = JSON.parse(localStorage.getItem(STORAGE) || "[]");
        if (!Array.isArray(raw) || raw.length > 50)
          throw Error("Invalid saved orders");
        setOrders(
          raw.flatMap((item) => {
            const parsed = savedTriggerSchema.safeParse(item);
            return parsed.success ? [parsed.data] : [];
          }),
        );
      } catch {
        setStorageError(
          "Saved orders could not be read. New orders will be kept in this tab if storage is unavailable.",
        );
      }
    };
    read();
    setLoaded(true);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(orders));
    } catch {
      setStorageError(
        "Browser storage unavailable. Keep this tab open to retain these orders.",
      );
    }
  }, [orders, loaded]);
  useEffect(() => {
    if (selected)
      document
        .getElementById("trigger-review")
        ?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [selected]);
  const markets = query.data?.markets || [];
  const eligible = markets.filter(
    (m) =>
      m.marketStatus === "active" &&
      m.tickSpace != null &&
      m.maturityDateUnixTs * 1000 > now,
  );
  const market =
    eligible.find((m) => m.vaultAddress === vault) ||
    (!vault ? eligible[0] : undefined);
  const stamp = query.isError ? undefined : query.data?.fetchedAt;
  const active = orders.find((o) => o.id === selected);
  const activeMarket = markets.find(
    (m) => m.vaultAddress === active?.trigger.vault,
  );
  function update(id: string, change: Partial<SavedTrigger>) {
    setOrders((all) => all.map((o) => (o.id === id ? { ...o, ...change } : o)));
  }
  function create() {
    try {
      if (!market) throw Error("Select an active CLMM market.");
      toRaw(amount, market.decimals);
      if (!target.trim()) throw Error("Enter a target APY.");
      if (orders.length >= 50)
        throw Error(
          "Remove a finished order before adding another (50 maximum).",
        );
      const order = savedTriggerSchema.parse({
        id: crypto.randomUUID(),
        side,
        amount,
        createdAt: Date.now(),
        status: "active",
        trigger: {
          vault: market.vaultAddress,
          direction,
          targetPercent: Number(target),
          expiresAt: Math.min(
            Date.now() + hours * 3600000,
            market.maturityDateUnixTs * 1000,
          ),
        },
      });
      setOrders((all) => [order, ...all]);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error && e.message.length < 180
          ? e.message
          : "Enter a positive amount and an APY between 0% and 10,000%.",
      );
    }
  }
  return (
    <div className="radar-page trigger-page">
      <header className="radar-hero">
        <div>
          <span className="radar-eyebrow">
            <Crosshair size={16} /> 7571 Works / CONDITIONAL TRADING
          </span>
          <h1>Execution Rules</h1>
          <p>
            Define your rate condition and prepare an action. Review and authorize execution when the market matches.
          </p>
        </div>
        <button disabled={query.isFetching} onClick={() => query.refetch()}>
          <RefreshCw size={15} /> Refresh APYs
        </button>
      </header>
      <div className="radar-summary">
        <div>
          <span>Watching</span>
          <strong>
            {
              orders.filter(
                (o) =>
                  o.status === "active" &&
                  triggerState(
                    o.trigger,
                    markets.find((m) => m.vaultAddress === o.trigger.vault),
                    stamp,
                    now,
                  ) === "Waiting",
              ).length
            }
          </strong>
        </div>
        <div>
          <span>Ready for review</span>
          <strong>
            {
              orders.filter(
                (o) =>
                  o.status === "active" &&
                  triggerState(
                    o.trigger,
                    markets.find((m) => m.vaultAddress === o.trigger.vault),
                    stamp,
                    now,
                  ) === "Ready",
              ).length
            }
          </strong>
        </div>
        <div>
          <span>Latest market check</span>
          <strong>
            {stamp ? new Date(stamp).toLocaleTimeString() : "Unavailable"}
          </strong>
        </div>
      </div>
      <p className="radar-note">
        Wallet-approved conditional orders. Checks refresh every 30 seconds
        while this page is open. Orders are stored in this browser; funds stay
        in your wallet. No background execution or funds reserved.
      </p>
      <section
        className="panel trigger-form"
        aria-label="Create APY trigger order"
      >
        <h2>Define an execution rule</h2>
        <div className="radar-controls">
          <label>
            Market
            <select
              value={market?.vaultAddress || vault}
              onChange={(e) => setVault(e.target.value)}
            >
              <option value="" disabled>
                Choose a route
              </option>
              {eligible.map((m) => (
                <option key={m.vaultAddress} value={m.vaultAddress}>
                  {m.tokenName} ·{" "}
                  {new Date(m.maturityDateUnixTs * 1000).toLocaleDateString()} ·{" "}
                  {pct(m.impliedApy)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Action
            <select
              value={side}
              onChange={(e) => setSide(e.target.value as "Buy" | "Sell")}
            >
              <option value="Buy">Buy Principal</option>
              <option value="Sell">Sell Principal</option>
            </select>
          </label>
          <label>
            Trigger when implied APY
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as "gte" | "lte")}
            >
              <option value="gte">At or above ≥</option>
              <option value="lte">At or below ≤</option>
            </select>
          </label>
          <label>
            Target APY (%)
            <input
              inputMode="decimal"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <label>
            {side === "Buy" ? "Settlement-token amount" : "Principal amount"}
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Expires after
            <select
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
            >
              <option value={1}>1 hour</option>
              <option value={24}>24 hours</option>
              <option value={168}>7 days</option>
              <option value={720}>30 days</option>
            </select>
          </label>
        </div>
        <p className="footnote">
          Buy amounts use the market’s settlement token, identified in the live
          quote. Sell amounts use Principal. Expiry is capped at maturity. The trigger
          tracks indexed implied APY in{" "}
          {market?.quoteAsset.ticker || "the quote asset"}; it does not
          guarantee the execution APY. Review price impact and minimum output
          before signing.
        </p>
        <button
          className="primary"
          disabled={!loaded || !market || busy}
          onClick={create}
        >
          Create trigger order
        </button>
        {error && <p role="alert">{error}</p>}
        {storageError && <p role="alert">{storageError}</p>}
      </section>
      {query.isError && (
        <State
          title="Route data unavailable"
          detail="Order execution is blocked until fresh market data is available."
          retry={() => query.refetch()}
        />
      )}
      <section aria-label="Your trigger orders">
        <h2>Saved execution rules</h2>
        {!orders.length ? (
          <State
            title="Set the conditions for your next operation"
            detail="Choose a market, target APY and amount to create your first conditional order."
          />
        ) : (
          <div className="radar-grid">
            {orders.map((o) => {
              const m = markets.find((m) => m.vaultAddress === o.trigger.vault);
              const state =
                o.status === "active"
                  ? triggerState(o.trigger, m, stamp, now)
                  : o.status;
              return (
                <article className="panel radar-card" key={o.id}>
                  <div className="radar-card-head">
                    <span>{o.side} Principal</span>
                    <span
                      className={
                        state === "Ready" ? "badge trigger-ready" : "badge"
                      }
                    >
                      {state}
                    </span>
                  </div>
                  <h3>
                    {m && (
                      <TokenIcon
                        mint={m.underlyingAsset.mint}
                        name={m.tokenName}
                        className="inline-token"
                      />
                    )}{" "}
                    {m?.tokenName || o.trigger.vault.slice(0, 8) + "…"}
                  </h3>
                  <div className="radar-apy">
                    {o.trigger.direction === "gte" ? "≥" : "≤"}{" "}
                    {o.trigger.targetPercent}%
                    <span>
                      target implied APY · {m?.quoteAsset.ticker || "—"}
                    </span>
                  </div>
                  <p>
                    Current: {m ? pct(m.impliedApy) : "—"} · Amount: {o.amount}{" "}
                    {o.side === "Sell" ? "Principal" : "settlement tokens"}
                  </p>
                  <p className="footnote">
                    Expires {new Date(o.trigger.expiresAt).toLocaleString()}
                  </p>
                  <div className="radar-card-actions">
                    {o.status === "active" && (
                      <>
                        <button
                          className="primary"
                          disabled={busy || state !== "Ready"}
                          onClick={() => setSelected(o.id)}
                        >
                          Review & trade
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            update(o.id, { status: "paused" });
                            if (selected === o.id) setSelected(null);
                          }}
                        >
                          Pause
                        </button>
                      </>
                    )}
                    {o.status === "paused" && (
                      <button
                        disabled={busy || now >= o.trigger.expiresAt}
                        onClick={() => update(o.id, { status: "active" })}
                      >
                        Resume
                      </button>
                    )}
                    {["active", "paused"].includes(o.status) && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          update(o.id, { status: "cancelled" });
                          if (selected === o.id) setSelected(null);
                        }}
                      >
                        Cancel
                      </button>
                    )}
                    {["cancelled", "confirmed"].includes(o.status) && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          setOrders((all) => all.filter((x) => x.id !== o.id))
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {o.signature && (
                    <>
                      <p>
                        {o.status === "confirmed"
                          ? "Confirmed on Solana."
                          : "Submitted. Check the receipt before placing another order."}
                      </p>
                      <OnchainReference value={o.signature}>
                        Transaction receipt
                      </OnchainReference>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
      {active && activeMarket && (
        <section
          id="trigger-review"
          className="trigger-review"
          aria-label="Review triggered trade"
        >
          <div className="radar-card-head">
            <h2>
              Review {active.side.toLowerCase()} Principal · {activeMarket.tokenName}
            </h2>
            <button disabled={busy} onClick={() => setSelected(null)}>
              Close review
            </button>
          </div>
          <p className="radar-note">
            The server checks the APY condition before quoting and again before
            relaying your signed trade. Market APY can move before onchain
            confirmation; transaction output limits still apply.
          </p>
          <SwapPanel
            key={active.id}
            yieldTrade={{ market: activeMarket, kind: "PT", side: active.side }}
            trigger={active.trigger}
            initialAmount={active.amount}
            lockAmount
            onBusy={setBusy}
            onSubmitted={(signature) => {
              update(active.id, { status: "submitted", signature });
              setSelected(null);
              setBusy(false);
            }}
            onConfirmed={(signature) =>
              update(active.id, { status: "confirmed", signature })
            }
          />
        </section>
      )}
    </div>
  );
}

