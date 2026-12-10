"use client";
import { useQuery } from "@tanstack/react-query";
import { useLocal, fetchJson } from "@/hooks/data";
import { Title, Panel } from "./ui";
export function SettingsPage() {
  const [slippage, setSlippage] = useLocal("works-7571-slippage", 50);
  const q = useQuery({
    queryKey: ["network"],
    queryFn: () =>
      fetchJson<{ network: string; slot: number; jupiterConfigured: boolean }>(
        "/api/network",
      ),
    retry: false,
  });
  return (
    <>
      <Title
        title="Settings"
        description="Tune your workspace, quote tolerances and connection preferences. Your choices stay in this browser."
      />
      <Panel title="Appearance">
        <dl className="details"><div><dt>Workspace</dt><dd>Dark terminal</dd></div><div><dt>Typography</dt><dd>Monospace</dd></div><div><dt>Market view</dt><dd>Switch between table and cards on Markets</dd></div></dl>
      </Panel>
      <Panel title="Execution preferences">
        <label>
          Maximum swap slippage
          <select
            value={slippage}
            onChange={(e) => setSlippage(Number(e.target.value))}
          >
            <option value={10}>0.10%</option>
            <option value={50}>0.50%</option>
            <option value={100}>1.00%</option>
            <option value={300}>3.00%</option>
          </select>
        </label>
        <p>
          Quotes expire after 30 seconds. Every swap requires wallet approval
          and a passing simulation. Fees and routing are managed by Jupiter.
        </p>
      </Panel>
      <Panel title="Connection">
        <dl className="details">
          <div>
            <dt>RPC state</dt>
            <dd>
              {q.isPending
                ? "Checking…"
                : q.isError
                  ? "Unavailable"
                  : "Connected to " + q.data.network}
            </dd>
          </div>
          <div>
            <dt>Confirmed slot</dt>
            <dd>{q.data?.slot ?? "—"}</dd>
          </div>
          <div>
            <dt>Transaction authorization</dt>
            <dd>
              {q.data?.jupiterConfigured
                ? "Configured"
                : "Not confirmed / unavailable"}
            </dd>
          </div>
        </dl>
        {q.isError && <p className="notice">{q.error.message}</p>}
        <button onClick={() => q.refetch()}>Check connection</button>
      </Panel>
      <Panel title="Workspace data">
        <p>
          Market prices use each market’s quote asset. Portfolio USD estimates
          cover supported wallet balances. Custom RPC editing, and alternate
          chart styles are unavailable. Charts show sourced observations;
          advanced redemption and exchange-rate details appear on each market.
        </p>
        <button
          onClick={() => {
            setSlippage(50);
            localStorage.removeItem("works-7571-watchlist");
          }}
        >
          Reset preferences & clear watchlist
        </button>
      </Panel>
    </>
  );
}

