"use client";
import { tokenLabel } from "@/lib/token-labels";
import { waitForReceipt, type Receipt } from "@/lib/confirmation";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchJson, useLocal } from "@/hooks/data";
import { fromRaw } from "@/lib/analytics";
import { Panel, OnchainReference } from "./ui";
import { WalletButton } from "./shell";

type Operation =
  | "deposit"
  | "withdraw"
  | "split"
  | "merge"
  | "redeem"
  | "claim"
  | "lp-fees"
  | "lp-reward";
type Positions = {
  baseSymbol: string;
  decimals: number;
  matured: boolean;
  positions: {
    address: string;
    balance: string;
    lowerApy: number;
    upperApy: number;
  }[];
  ptBalance: string;
  lpRewards?: { id: string; mint: string; symbol: string; kind: string }[];
  ytBalance: string;
  depositedYtBalance: string;
  positionsError?: string | null;
  emissions?: {
    index: number;
    mint: string;
    symbol: string;
    decimals: number;
  }[];
};
type Order = {
  transaction: string;
  authorization: string;
  expiresAt: number;
  simulation: "passed";
  changes: { symbol: string; amount: string; decimals: number }[];
  minimum?: string;
  note: string;
};
const labels: Record<Operation, string> = {
  deposit: "Deposit liquidity",
  withdraw: "Withdraw liquidity",
  split: "Split",
  merge: "Merge",
  redeem: "Redeem Principal",
  claim: "Claim yield",
  "lp-fees": "Claim LP fees",
  "lp-reward": "Claim LP rewards",
};
const descriptions: Record<Operation, string> = {
  "lp-fees":
    "Collect trading fees as Principal and SY. This releases exactly 1 raw LP unit because the pool requires a nonzero withdrawal. Any principal from that unit is included in the receipt.",
  "lp-reward":
    "Collect configured LP token rewards. Refreshing farm rewards releases exactly 1 raw LP unit and also collects trading fees. Empty positions can claim previously staged rewards. Points are not tokens.",
  deposit:
    "Provide settlement tokens to a new liquidity position within your chosen APY range. Your position can move between Principal and SY as rates change.",
  withdraw:
    "Remove a percentage of your liquidity into the underlying asset, or receive Principal and SY separately.",
  split:
    "Split settlement tokens into Principal and Yield Rights for this maturity. Yield Rights is deposited automatically to earn yield.",
  merge:
    "Combine equal amounts of Principal and Yield Rights to recover settlement tokens before maturity. Wallet Yield Rights is used first, then deposited Yield Rights if needed.",
  redeem:
    "Redeem principal tokens after maturity at the vault’s redemption rate.",
  claim:
    "Collect accrued interest or an available reward from your deposited yield-token position. The simulation shows the assets available to receive.",
};

export function ManagementPanel({
  market,
  initialOperation,
}: {
  market: { vaultAddress: string; maturityDateUnixTs?: number };
  initialOperation?: "deposit";
}) {
  const { publicKey, signTransaction } = useWallet();
  const wallet = publicKey?.toBase58();
  const query = useQueryClient();
  const [slippage] = useLocal("works-7571-slippage", 50);
  const [operation, setOperation] = useState<Operation>(
    initialOperation ?? (market.maturityDateUnixTs == null ? "redeem" : "split"),
  );
  const [amount, setAmount] = useState("");
  const [position, setPosition] = useState("");
  const [percentage, setPercentage] = useState("100");
  const [lower, setLower] = useState("1");
  const [upper, setUpper] = useState("30");
  const [claimChoice, setClaimChoice] = useState("interest");
  const [withdrawOutput, setWithdrawOutput] = useState("underlying");
  const [rewardId, setRewardId] = useState("");
  const lpOperation = ["withdraw", "lp-fees", "lp-reward"].includes(operation);
  const claimOperation = ["claim", "lp-fees", "lp-reward"].includes(operation);
  const [order, setOrder] = useState<(Order & { context: string }) | null>(
    null,
  );
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [signature, setSignature] = useState("");
  const [now, setNow] = useState(0);
  const lock = useRef(false);
  const context = JSON.stringify([
    wallet,
    market.vaultAddress,
    operation,
    amount,
    position,
    percentage,
    lower,
    upper,
    slippage,
    claimChoice,
    withdrawOutput,
    rewardId,
  ]);
  const current = useRef(context);
  current.current = context;
  const positions = useQuery({
    queryKey: ["positions", market.vaultAddress, wallet],
    queryFn: () =>
      fetchJson<Positions>(
        "/api/positions?" +
          new URLSearchParams({ vault: market.vaultAddress, owner: wallet! }),
      ),
    enabled: !!wallet,
    staleTime: 15000,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const selected =
    positions.data?.positions.find((p) => p.address === position) ||
    positions.data?.positions[0];
  const matured =
    positions.data?.matured ??
    (market.maturityDateUnixTs == null
      ? undefined
      : market.maturityDateUnixTs * 1000 <= Date.now());
  const selectedReward =
    positions.data?.lpRewards?.find((r) => r.id === rewardId) ||
    positions.data?.lpRewards?.[0];
  const blocked =
    operation === "redeem"
      ? matured === false
      : ["split", "merge", "deposit"].includes(operation) && matured === true;
  useEffect(() => {
    setOrder(null);
    setStatus("");
  }, [context]);
  useEffect(() => {
    if (!order) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [order]);
  useEffect(
    () => () => {
      current.current = "unmounted";
    },
    [],
  );
  const expired = !!order && now >= order.expiresAt;

  async function prepare() {
    if (!wallet || lock.current) return;
    lock.current = true;
    setBusy(true);
    setOrder(null);
    const requestedContext = context;
    setStatus("Checking balances and simulating the operation…");
    try {
      let inputAmount = amount;
      if (operation === "withdraw") {
        if (!selected)
          throw Error("No liquidity position is available for this market.");
        if (
          !/^\d{1,3}(\.\d{1,2})?$/.test(percentage) ||
          Number(percentage) <= 0 ||
          Number(percentage) > 100
        )
          throw Error(
            "Enter a withdrawal percentage above 0 and at most 100, with up to two decimals.",
          );
        const hundredths = BigInt(Math.round(Number(percentage) * 100));
        inputAmount = (
          (BigInt(selected.balance) * hundredths) /
          10000n
        ).toString();
        if (inputAmount === "0")
          throw Error("This percentage is too small for the position balance.");
      }
      if (
        operation === "deposit" &&
        (!lower.trim() ||
          !upper.trim() ||
          !Number.isFinite(Number(lower)) ||
          !Number.isFinite(Number(upper)) ||
          Number(lower) < 0 ||
          Number(upper) <= Number(lower))
      )
        throw Error(
          "Enter an APY range with an upper bound greater than the lower bound.",
        );
      const result = await fetchJson<Order>("/api/positions/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vault: market.vaultAddress,
          taker: wallet,
          operation,
          amount: claimOperation ? undefined : inputAmount,
          withdrawOutput: operation === "withdraw" ? withdrawOutput : undefined,
          rewardId: operation === "lp-reward" ? selectedReward?.id : undefined,
          slippageBps: slippage,
          position: lpOperation ? selected?.address : undefined,
          lowerApy: operation === "deposit" ? Number(lower) / 100 : undefined,
          upperApy: operation === "deposit" ? Number(upper) / 100 : undefined,
          claimKind:
            operation === "claim"
              ? claimChoice === "interest"
                ? "interest"
                : "emission"
              : undefined,
          emissionIndex:
            operation === "claim" && claimChoice !== "interest"
              ? Number(claimChoice)
              : undefined,
        }),
      });
      if (current.current !== requestedContext) return;
      setNow(Date.now());
      setOrder({ ...result, context: requestedContext });
      setStatus(
        "Simulation passed. Review the balance changes before approving.",
      );
    } catch (e) {
      if (current.current === requestedContext)
        setStatus(e instanceof Error ? e.message : "Simulation failed.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function execute() {
    if (!order || !publicKey || !signTransaction || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      if (current.current !== order.context)
        throw Error("Inputs or wallet changed. Simulate again.");
      if (Date.now() >= order.expiresAt)
        throw Error("Quote expired. Simulate again.");
      const tx = VersionedTransaction.deserialize(
        Uint8Array.from(atob(order.transaction), (c) => c.charCodeAt(0)),
      );
      if (!tx.message.staticAccountKeys[0].equals(publicKey))
        throw Error("Wallet changed. Simulate again.");
      setStatus("Awaiting wallet approval…");
      const signed = await signTransaction(tx);
      if (current.current !== order.context)
        throw Error("Inputs or wallet changed. Nothing submitted.");
      if (Date.now() >= order.expiresAt)
        throw Error(
          "Quote expired while awaiting approval. Nothing submitted.",
        );
      setOrder(null);
      setStatus("Submitting signed transaction…");
      const result = await fetchJson<{
        signature?: string;
        status: string;
        error?: string;
      }>("/api/swap/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorization: order.authorization,
          signedTransaction: btoa(String.fromCharCode(...signed.serialize())),
        }),
      });
      if (result.signature) setSignature(result.signature);
      if (
        result.status !== "Success" &&
        !(result.status === "Unknown" && result.signature)
      )
        throw Error(
          result.error ||
            "Confirmation unknown. Check the receipt before retrying.",
        );
      if (!result.signature)
        throw Error("No receipt returned. Confirmation is unknown.");
      setStatus("Submitted. Waiting for onchain confirmation…");
      const confirmation = await waitForReceipt(() =>
        fetchJson<Receipt>("/api/transaction?signature=" + result.signature, {
          signal: AbortSignal.timeout(8000),
        }),
      );
      if (confirmation === "confirmed") {
        setStatus("Confirmed on Solana mainnet.");
        await Promise.all([
          query.invalidateQueries({ queryKey: ["portfolio"] }),
          query.invalidateQueries({ queryKey: ["positions"] }),
          query.invalidateQueries({ queryKey: ["markets"] }),
        ]);
        return;
      }
      setStatus(
        "Submitted; confirmation pending. Check the receipt before retrying.",
      );
    } catch (e) {
      setOrder(null);
      setStatus(
        e instanceof Error ? e.message : "Transaction was not confirmed.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Panel
      title={["deposit", "withdraw", "lp-fees", "lp-reward"].includes(operation) ? "Liquidity Engine" : "Position Console"}
      action={<span className="badge">Exponent</span>}
    >
      <label>
        Operation
        <select
          value={operation}
          aria-label="Operation"
          disabled={busy}
          onChange={(e) => setOperation(e.target.value as Operation)}
        >
          {Object.entries(labels).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">{descriptions[operation]}</p>
      {market.maturityDateUnixTs == null && (
        <div className="footnote">
          Vault:{" "}
          <OnchainReference value={market.vaultAddress}>
            {market.vaultAddress.slice(0, 8)}…{market.vaultAddress.slice(-6)}
          </OnchainReference>
          .{" "}
          {matured == null
            ? "Connect your wallet to check vault maturity and balances onchain."
            : matured
              ? "This vault has matured."
              : "This vault has not matured."}
        </div>
      )}
      {operation === "claim" && (
        <label>
          Claim asset
          <select
            value={claimChoice}
            disabled={busy}
            onChange={(e) => setClaimChoice(e.target.value)}
          >
            <option value="interest">Accrued interest</option>
            {positions.data?.emissions?.map((emission) => (
              <option key={emission.index} value={emission.index}>
                {emission.symbol} rewards
              </option>
            ))}
          </select>
        </label>
      )}
      {positions.data && (
        <dl className="details">
          <div>
            <dt>Wallet Principal</dt>
            <dd>
              {fromRaw(positions.data.ptBalance, positions.data.decimals)}
            </dd>
          </div>
          <div>
            <dt>Wallet Yield Rights</dt>
            <dd>
              {fromRaw(positions.data.ytBalance, positions.data.decimals)}
            </dd>
          </div>
          <div>
            <dt>Deposited Yield Rights</dt>
            <dd>
              {fromRaw(
                positions.data.depositedYtBalance,
                positions.data.decimals,
              )}
            </dd>
          </div>
        </dl>
      )}
      {wallet && positions.isPending && (
        <p className="footnote">Loading onchain positions…</p>
      )}
      {positions.isError && (
        <p className="notice">
          {positions.error.message}{" "}
          <button disabled={busy} onClick={() => positions.refetch()}>
            Retry balances
          </button>
        </p>
      )}
      {positions.data?.positionsError && (
        <p className="notice">
          {positions.data.positionsError}{" "}
          <button disabled={busy} onClick={() => positions.refetch()}>
            Retry liquidity positions
          </button>
        </p>
      )}
      {operation === "withdraw" && (
        <label>
          Receive
          <select
            value={withdrawOutput}
            aria-label="Receive"
            disabled={busy}
            onChange={(e) => setWithdrawOutput(e.target.value)}
          >
            <option value="underlying">
              Underlying asset (
              {positions.data?.baseSymbol || "settlement token"})
            </option>
            <option value="tokens">Principal + SY</option>
          </select>
        </label>
      )}
      {operation === "withdraw" && withdrawOutput === "underlying" && (
        <p className="footnote">
          {matured
            ? "Matured Principal and SY are redeemed directly into the underlying asset in one transaction. Isolated token accounts protect existing wallet balances. Their rent is returned on success; changed withdrawal amounts require a fresh simulation."
            : "Principal is converted to SY and redeemed into the underlying asset in one transaction. Slippage protection applies to the Principal conversion; the total payout can vary with the LP mix and exchange rate."}
        </p>
      )}
      {operation === "lp-reward" && (
        <label>
          LP reward
          <select
            value={selectedReward?.id || ""}
            aria-label="LP reward"
            disabled={busy || !selectedReward}
            onChange={(e) => setRewardId(e.target.value)}
          >
            {!selectedReward && (
              <option value="">No token rewards configured</option>
            )}
            {positions.data?.lpRewards?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.kind}: {r.symbol} ({r.mint})
              </option>
            ))}
          </select>
        </label>
      )}
      {operation === "lp-reward" && selectedReward && (
        <div className="footnote">
          <OnchainReference value={selectedReward.mint}>
            Verify reward token mint
          </OnchainReference>
        </div>
      )}
      {lpOperation ? (
        <>
          <label>
            Liquidity position
            <select
              disabled={busy || !positions.data?.positions.length}
              value={selected?.address || ""}
              onChange={(e) => setPosition(e.target.value)}
            >
              {!positions.data?.positions.length && (
                <option value="">
                  {positions.data?.positionsError
                    ? "Position discovery unavailable"
                    : positions.isPending && wallet
                      ? "Loading positions…"
                      : "No position found"}
                </option>
              )}
              {positions.data?.positions.map((p) => (
                <option key={p.address} value={p.address}>
                  {p.address.slice(0, 5)}…{p.address.slice(-4)} ·{" "}
                  {(p.lowerApy * 100).toFixed(2)}–
                  {(p.upperApy * 100).toFixed(2)}% APY
                </option>
              ))}
            </select>
          </label>
          {operation === "withdraw" && (
            <label>
              Withdraw percentage
              <input
                inputMode="decimal"
                value={percentage}
                disabled={busy}
                onChange={(e) => setPercentage(e.target.value)}
              />
            </label>
          )}
          {selected && (
            <p className="footnote">
              Position balance: {selected.balance} raw LP units.
              {operation === "withdraw" &&
                " The percentage is rounded down to whole units."}
            </p>
          )}
          {operation === "withdraw" && Number(percentage) === 100 && (
            <p className="footnote">
              A full withdrawal closes this LP position. Claim available LP
              rewards first.
            </p>
          )}
        </>
      ) : (
        !claimOperation && (
          <label>
            {operation === "merge"
              ? "Amount of each Principal and Yield Rights"
              : operation === "redeem"
                ? "Principal to redeem"
                : `Amount in ${positions.data?.baseSymbol || "settlement tokens"}`}
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              disabled={busy}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        )
      )}
      {operation === "deposit" && (
        <>
          <label>
            Lower APY (%)
            <input
              inputMode="decimal"
              value={lower}
              disabled={busy}
              onChange={(e) => setLower(e.target.value)}
            />
          </label>
          <label>
            Upper APY (%)
            <input
              inputMode="decimal"
              value={upper}
              disabled={busy}
              onChange={(e) => setUpper(e.target.value)}
            />
          </label>
          <p className="footnote">
            The range is aligned to the pool’s tick spacing. Concentrated
            liquidity can stop earning trading fees outside its range.
          </p>
        </>
      )}
      {blocked && (
        <p className="notice">
          {operation === "redeem"
            ? "Principal redemption becomes available after this market matures."
            : "This operation is unavailable after maturity."}
        </p>
      )}
      {order && (
        <>
          <h3>Simulated account changes</h3>
          <dl className="details">
            {order.changes.map((change, i) => (
              <div key={i}>
                <dt>{tokenLabel(change.symbol)}</dt>
                <dd>
                  {BigInt(change.amount) > 0n
                    ? "+"
                    : BigInt(change.amount) < 0n
                      ? "−"
                      : ""}
                  {fromRaw(change.amount.replace(/^-/, ""), change.decimals)}
                </dd>
              </div>
            ))}
          </dl>
          {order.minimum && (
            <p className="footnote">Protocol limit: {order.minimum}</p>
          )}
          <p className="footnote">{order.note}</p>
          <p className="footnote">
            {expired
              ? "Quote expired. Simulate again."
              : `Quote expires in ${Math.max(0, Math.ceil((order.expiresAt - now) / 1000))} seconds.`}
          </p>
        </>
      )}
      <p className="footnote">
        {operation === "deposit" || (operation === "withdraw" && !matured)
          ? `Slippage limit: ${slippage / 100}%. `
          : "Settlement follows the protocol’s exchange rate; the simulated output can change as that rate changes. "}
        SOL is required for network fees and account rent.
      </p>
      {wallet ? (
        <button
          className="primary full"
          disabled={
            busy ||
            blocked ||
            !signTransaction ||
            (lpOperation
              ? !selected ||
                (operation !== "lp-reward" &&
                  BigInt(selected.balance) === 0n) ||
                (operation === "lp-reward" && !selectedReward)
              : !claimOperation && !amount)
          }
          onClick={order && !expired ? execute : prepare}
        >
          {busy
            ? "Processing…"
            : order && !expired
              ? "Approve operation in wallet"
              : "Simulate operation"}
        </button>
      ) : (
        <WalletButton />
      )}
      {order && (
        <button
          className="full"
          disabled={busy}
          onClick={() => {
            setOrder(null);
            setStatus("");
          }}
        >
          Discard operation
        </button>
      )}
      {wallet && !signTransaction && (
        <p className="notice">
          Connect a wallet that supports Solana transaction signing.
        </p>
      )}
      <p className="transaction-status" role="status">
        {status ||
          "Review a simulated transaction here, then approve it in your wallet."}
      </p>
      {signature && (
        <OnchainReference value={signature}>
          View operation receipt
        </OnchainReference>
      )}
    </Panel>
  );
}

