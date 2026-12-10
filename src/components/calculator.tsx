"use client";
import { useState } from "react";
import { yieldScenario, ptValue, fixedApy, num, pct } from "@/lib/analytics";
import { Panel } from "./ui";
export function Calculator() {
  const [mode, setMode] = useState("YT");
  const [amount, setAmount] = useState("1000");
  const [days, setDays] = useState("90");
  const [apy, setApy] = useState("8");
  const [price, setPrice] = useState("0.02");
  const [redemption, setRedemption] = useState("1");
  const [fees, setFees] = useState("0");
  const result = yieldScenario(+amount, +price, +apy / 100, +days, +fees);
  return (
    <Panel
      title="Outcome Simulator"
      action={<span className="badge">Model · custom parameters</span>}
    >
      <div className="tabs small">
        {["YT", "PT"].map((m) => (
          <button
            key={m}
            className={mode === m ? "active" : ""}
            onClick={() => {
              setMode(m);
              setPrice(m === "YT" ? "0.02" : "0.98");
            }}
          >
            {m === "YT" ? "Future yield" : "Fixed yield"}
          </button>
        ))}
      </div>
      <div className="calculator-grid">
        <label>
          Allocation (quote units)
          <input
            type="number"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Days to maturity
          <input
            type="number"
            min="1"
            max="3650"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <label>
          Assumed future APY (%)
          <input
            type="number"
            min="0"
            max="1000"
            value={apy}
            onChange={(e) => setApy(e.target.value)}
          />
        </label>
        <label>
          Entry price (quote units)
          <input
            type="number"
            min="0.000001"
            step="0.001"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        {mode === "PT" ? (
          <label>
            Redemption / Principal (same units)
            <input
              type="number"
              min="0.000001"
              step="0.01"
              value={redemption}
              onChange={(e) => setRedemption(e.target.value)}
            />
          </label>
        ) : (
          <label>
            Yield fee (basis points)
            <input
              type="number"
              min="0"
              max="9999"
              value={fees}
              onChange={(e) => setFees(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="calc-results">
        {mode === "YT" ? (
          <>
            <div>
              <span>Estimated yield proceeds</span>
              <strong>
                {num(result?.proceeds)} <small>units</small>
              </strong>
            </div>
            <div>
              <span>Net outcome at maturity</span>
              <strong>
                {num(result?.pnl)} <small>units</small>
              </strong>
            </div>
            <div>
              <span>Break-even APY</span>
              <strong>{pct(result?.breakEven)}</strong>
            </div>
          </>
        ) : (
          <>
            <div>
              <span>Entry implied APY</span>
              <strong>{pct(fixedApy(+price, +redemption, +days))}</strong>
            </div>
            <div>
              <span>Scenario fair price / Principal</span>
              <strong>{num(ptValue(+redemption, +apy / 100, +days), 6)}</strong>
            </div>
            <div>
              <span>Gross redemption</span>
              <strong>
                {+price > 0 ? num((+amount / +price) * +redemption) : "—"}
              </strong>
            </div>
          </>
        )}
      </div>
      {mode === "YT" && result && (
        <div className="sensitivity">
          <h3>Rate sensitivity</h3>
          {[0, 0.5, 1, 1.5, 2].map((mult) => {
            const r = yieldScenario(
              +amount,
              +price,
              (+apy / 100) * mult,
              +days,
              +fees,
            );
            return (
              <div key={mult}>
                <span>{pct((+apy / 100) * mult)} assumed APY</span>
                <span className="num">{num(r?.pnl)} net units</span>
                <div
                  className="sensitivity-bar"
                  style={{
                    width: `${Math.min(100, (Math.abs(r?.pnl || 0) / Math.max(+amount, 1)) * 50)}%`,
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
      <p className="footnote">
        Educational model, not a quote. ACT/365 effective annual compounding;
        constant future rate; Yield Rights purchased exposure earns yield until maturity
        and expires with no principal redemption. Excludes network fees,
        entry/exit fees, exchange-rate changes, principal losses, rewards and
        early-sale value. Principal redemption is an explicit assumption, never a
        guaranteed 1:1 claim.
      </p>
    </Panel>
  );
}

