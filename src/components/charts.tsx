"use client";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ScatterChart,
  Scatter,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/hooks/data";
import { useState } from "react";
import { State } from "./ui";
import type { Market } from "@/types/market";
import { daysRemaining } from "@/lib/analytics";
export function YieldChart({ vault }: { vault: string }) {
  const [days, setDays] = useState(7);
  const [metric, setMetric] = useState("impliedApy");
  const q = useQuery({
    queryKey: ["history", vault, days],
    queryFn: () =>
      fetchJson<{
        data: {
          timestamp: string;
          impliedApy: number;
          ptPrice: number;
          ytPrice: number;
        }[];
      }>("/api/history?vault=" + vault + "&days=" + days),
    staleTime: 300000,
  });
  const rows = (q.data?.data || []).map((r) => ({
    ...r,
    time: new Date(r.timestamp).getTime(),
    impliedApy: r.impliedApy * 100,
  }));
  return (
    <>
      <div className="chart-controls">
        <div className="tabs small">
          {[
            ["impliedApy", "Implied yield"],
            ["ptPrice", "Principal price"],
            ["ytPrice", "Yield Rights price"],
          ].map(([key, label]) => (
            <button
              className={metric === key ? "active" : ""}
              key={key}
              onClick={() => setMetric(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="Chart period"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value="1">24 hours</option>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
        </select>
      </div>
      {q.isPending ? (
        <State title="Loading indexed observations…" />
      ) : q.isError ? (
        <State
          title="History unavailable"
          detail={q.error.message}
          retry={() => q.refetch()}
        />
      ) : !rows.length ? (
        <State
          title="No observations in this period"
          detail="Try a longer interval. No synthetic price history is shown."
        />
      ) : (
        <div className="chart">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={rows}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis
                dataKey="time"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(v) =>
                  new Date(v).toLocaleDateString("en-GB", {
                    month: "short",
                    day: "numeric",
                  })
                }
                stroke="var(--muted)"
                tickLine={false}
                axisLine={false}
                minTickGap={45}
              />
              <YAxis
                domain={["auto", "auto"]}
                stroke="var(--muted)"
                tickFormatter={(v) =>
                  Number(v).toFixed(metric === "impliedApy" ? 1 : 3)
                }
                tickLine={false}
                axisLine={false}
                width={50}
              />
              <Tooltip
                labelFormatter={(v) => new Date(Number(v)).toLocaleString()}
                contentStyle={{
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  color: "var(--text)",
                }}
              />
              <Line
                type="linear"
                dataKey={metric}
                stroke="var(--accent)"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="chart-source">
        Historical · Exponent indexed observations ·{" "}
        {metric === "impliedApy" ? "APY (%)" : "Price in quote asset"} · Up to
        5,000 earliest observations in window
      </p>
    </>
  );
}
export function YieldCurve({ markets }: { markets: Market[] }) {
  const data = markets
    .filter(
      (m) => daysRemaining(m.maturityDateUnixTs) > 0 && m.impliedApy != null,
    )
    .map((m) => ({
      days: Math.ceil(daysRemaining(m.maturityDateUnixTs)),
      apy: m.impliedApy! * 100,
      name: m.tokenName,
    }));
  return data.length ? (
    <>
      <div className="chart">
        <ResponsiveContainer width="100%" height={230}>
          <ScatterChart>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis
              type="number"
              dataKey="days"
              name="Days to maturity"
              unit="d"
              stroke="var(--muted)"
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="number"
              dataKey="apy"
              name="Implied APY"
              unit="%"
              stroke="var(--muted)"
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
              }}
            />
            <Scatter
              data={data}
              fill="var(--accent)"
              isAnimationActive={false}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-source">
        Cross-asset observations, not a fitted yield curve. Compare
        like-for-like assets and risks.
      </p>
    </>
  ) : (
    <State title="No rate observations available" />
  );
}

