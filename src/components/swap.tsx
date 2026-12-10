"use client";
import { tokenLabel } from "@/lib/token-labels";
import type { ApyTrigger } from "@/lib/apy-trigger";
import { waitForReceipt, type Receipt } from "@/lib/confirmation";
import { TokenIcon } from "./token-icon";
import { useRef, useState, useEffect } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TOKENS } from "@/lib/solana";
import { toRaw, fromRaw } from "@/lib/analytics";
import { fetchJson, useLocal } from "@/hooks/data";
import { Panel, OnchainReference } from "./ui";
import { WalletButton } from "./shell";
import type { ReactNode } from "react";
import type { Market } from "@/types/market";
type QuoteExtra = {
  inputSymbol?: string;
  outputSymbol?: string;
  decimals?: number;
  minOutAmount?: string;
  quoteCurrency?: string;
  quoteValueLimit?: string | null;
  settlementNote?: string | null;
  simulatedInAmount?: string;
};
type Order = QuoteExtra & {
  transaction: string;
  requestId: string;
  outAmount: string;
  inAmount: string;
  expiresAt: number;
  authorization: string;
  router: string;
  feeBps: number;
  feeMint: string;
  slippageBps: number;
  priceImpactPct?: string;
  signatureFeeLamports?: number;
  prioritizationFeeLamports?: number;
};
export function SwapPanel({
  yieldTrade,
  onBusy,
  controls,
  initialAmount = "",
  onConfirmed,
  onSubmitted,
  lockedSwap,
  lockAmount = false,
  trigger,
}: {
  yieldTrade?: { market: Market; kind: "PT" | "YT"; side: "Buy" | "Sell" };
  onBusy?: (busy: boolean) => void;
  controls?: ReactNode;
  initialAmount?: string;
  onConfirmed?: (signature: string) => void;
  onSubmitted?: (signature: string) => void;
  lockedSwap?: {
    input: { mint: string; symbol: string; decimals: number };
    output: { mint: string; symbol: string; decimals: number };
  };
  lockAmount?: boolean;
  trigger?: ApyTrigger;
}) {
  const { publicKey, signTransaction } = useWallet();
  const query = useQueryClient();
  const [inputMint, setInputMint] = useState(
    lockedSwap?.input.mint || TOKENS[0].mint,
  );
  const [outputMint, setOutputMint] = useState(
    lockedSwap?.output.mint || TOKENS[1].mint,
  );
  const tokenQuery = useQuery({
    queryKey: ["swap-tokens"],
    queryFn: () =>
      fetchJson<{
        tokens: { mint: string; symbol: string; decimals: number }[];
      }>("/api/swap/tokens"),
    enabled: !yieldTrade && !lockedSwap,
    staleTime: 60000,
  });
  const swapTokens = tokenQuery.data?.tokens || TOKENS;
  const [amount, setAmount] = useState(initialAmount);
  const [slippage] = useLocal("works-7571-slippage", 50);
  const [order, setOrder] = useState<Order | null>(null);
  const [preview, setPreview] = useState<
    | (QuoteExtra & {
        outAmount: string;
        router: string;
        feeBps: number;
        priceImpactPct?: string;
        executionConfigured: boolean;
      })
    | null
  >(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [signature, setSignature] = useState("");
  const [now, setNow] = useState(Date.now());
  const lock = useRef(false);
  const context = JSON.stringify([
    publicKey?.toBase58(),
    inputMint,
    outputMint,
    amount,
    slippage,
    yieldTrade?.market.vaultAddress,
    yieldTrade?.kind,
    yieldTrade?.side,
    trigger,
  ]);
  const current = useRef(context);
  current.current = context;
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
  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);
  useEffect(() => {
    setOrder(null);
    setPreview(null);
    setStatus("");
  }, [publicKey?.toBase58(), slippage, inputMint, outputMint]);
  const input = yieldTrade
    ? {
        mint: yieldTrade.market.underlyingAsset.mint,
        symbol:
          yieldTrade.side === "Buy" ? "Settlement token" : yieldTrade.kind,
        decimals: yieldTrade.market.decimals,
      }
    : lockedSwap?.input ||
      swapTokens.find((t) => t.mint === inputMint) ||
      TOKENS[0];
  const output = yieldTrade
    ? {
        mint: yieldTrade.market.ptMint,
        symbol:
          yieldTrade.side === "Buy"
            ? yieldTrade.kind
            : yieldTrade.market.underlyingAsset.ticker,
        decimals: yieldTrade.market.decimals,
      }
    : lockedSwap?.output ||
      swapTokens.find((t) => t.mint === outputMint) ||
      TOKENS[1];
  const yieldBody = yieldTrade
    ? {
        trigger,
        vault: yieldTrade.market.vaultAddress,
        kind: yieldTrade.kind,
        side: yieldTrade.side,
        amount,
        slippageBps: slippage,
      }
    : null;
  async function readQuote() {
    setBusy(true);
    setOrder(null);
    setPreview(null);
    try {
      const p = await fetchJson<
        QuoteExtra & {
          outAmount: string;
          router: string;
          feeBps: number;
          priceImpactPct?: string;
          executionConfigured: boolean;
        }
      >(
        yieldTrade
          ? "/api/yield/quote"
          : "/api/swap/quote?" +
              new URLSearchParams({
                inputMint: input.mint,
                outputMint: output.mint,
                amount: toRaw(amount, input.decimals).toString(),
              }),
        yieldTrade
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(yieldBody),
            }
          : undefined,
      );
      if (current.current !== context) return;
      setPreview(p);
      setStatus(
        "Live indicative quote. " +
          (yieldTrade || p.executionConfigured
            ? "Request an executable quote to simulate and trade."
            : "Execution unavailable: transaction authorization is not configured."),
      );
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Quote unavailable");
    } finally {
      setBusy(false);
    }
  }
  async function quote() {
    if (!publicKey) return;
    setBusy(true);
    setOrder(null);
    setSignature("");
    setStatus("Checking mainnet and simulating route…");
    try {
      const q = await fetchJson<Order>(
        yieldTrade ? "/api/yield/order" : "/api/swap/order",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            yieldTrade
              ? { ...yieldBody, taker: publicKey.toBase58() }
              : {
                  inputMint: input.mint,
                  outputMint: output.mint,
                  amount: toRaw(amount, input.decimals).toString(),
                  taker: publicKey.toBase58(),
                  slippageBps: slippage,
                },
          ),
        },
      );
      if (current.current !== context) return;
      setOrder(q);
      setStatus(
        "Simulation passed. Review the quote, then approve in your wallet.",
      );
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Quote failed");
    } finally {
      setBusy(false);
    }
  }
  async function execute() {
    if (!order || !signTransaction || !publicKey || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      if (Date.now() >= order.expiresAt)
        throw Error("Quote expired. Get a new quote.");
      if (trigger)
        await fetchJson("/api/triggers/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(trigger),
        });
      if (current.current !== context)
        throw Error("Order changed. Request a new quote.");
      setStatus("Awaiting wallet approval…");
      const bytes = Uint8Array.from(atob(order.transaction), (c) =>
        c.charCodeAt(0),
      );
      const tx = VersionedTransaction.deserialize(bytes);
      if (
        !tx.message.staticAccountKeys
          .slice(0, tx.message.header.numRequiredSignatures)
          .some((k) => k.equals(publicKey))
      )
        throw Error("Wallet changed. Get a new quote.");
      const signed = await signTransaction(tx);
      if (current.current !== context)
        throw Error(
          "Inputs or wallet changed. Nothing submitted. Get a new quote.",
        );
      if (Date.now() >= order.expiresAt)
        throw Error(
          "Quote expired while awaiting approval. Nothing submitted.",
        );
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
      if (result.signature) {
        setSignature(result.signature);
        onSubmitted?.(result.signature);
      }
      if (
        result.status !== "Success" &&
        !(result.status === "Unknown" && result.signature)
      )
        throw Error(
          result.error ||
            "Provider reported execution failure. Check the receipt before retrying.",
        );
      if (!result.signature)
        throw Error("Provider returned no signature. Confirmation is unknown.");
      setOrder(null);
      setStatus("Submitted. Waiting for onchain confirmation…");
      const confirmation = await waitForReceipt(() =>
        fetchJson<Receipt>("/api/transaction?signature=" + result.signature, {
          signal: AbortSignal.timeout(8000),
        }),
      );
      if (confirmation === "confirmed") {
        setStatus("Confirmed on Solana mainnet.");
        onConfirmed?.(result.signature);
        await Promise.all([
          query.invalidateQueries({ queryKey: ["portfolio"] }),
          query.invalidateQueries({ queryKey: ["positions"] }),
          query.invalidateQueries({ queryKey: ["markets"] }),
        ]);
        return;
      }
      setStatus(
        "Submitted; confirmation pending. Check the explorer before retrying.",
      );
    } catch (e) {
      setStatus(
        e instanceof Error ? e.message : "Transaction was not confirmed.",
      );
      setOrder(null);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Panel
      title={
        yieldTrade ? `${yieldTrade.side} ${tokenLabel(yieldTrade.kind)}` : "Asset Exchange"
      }
      action={
        <span className="badge">
          {yieldTrade ? "Exponent CLMM" : "Jupiter V2"}
        </span>
      }
    >
      {controls}
      <p className="muted">
        {yieldTrade
          ? yieldTrade.kind === "YT"
            ? "Take exposure to future income through Yield Rights. Review each quote; the full purchase value remains at risk."
            : "Enter a principal-token route. Verify settlement units and minimum received before approval."
          : "Route assets into the next operation. Inspect the output and authorize the swap."}
      </p>
      {!yieldTrade && !lockedSwap && (
        <div className="two-col">
          <label>
            Pay with
            <select
              aria-label="Pay token"
              value={inputMint}
              disabled={busy}
              onChange={(e) => {
                setInputMint(e.target.value);
                if (e.target.value === outputMint) setOutputMint(inputMint);
                setAmount("");
              }}
            >
              {swapTokens.map((t) => (
                <option key={t.mint} value={t.mint}>
                  {t.symbol}
                </option>
              ))}
            </select>
          </label>
          <label>
            Receive
            <select
              aria-label="Receive token"
              value={outputMint}
              disabled={busy}
              onChange={(e) => {
                setOutputMint(e.target.value);
                if (e.target.value === inputMint) setInputMint(outputMint);
              }}
            >
              {swapTokens.map((t) => (
                <option key={t.mint} value={t.mint}>
                  {t.symbol}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {tokenQuery.isError && !yieldTrade && (
        <p className="notice">
          Token discovery unavailable. SOL and USDC remain selectable.
        </p>
      )}
      <label>
        {yieldTrade?.side === "Buy" ? "Input estimate" : "You pay"}{" "}
        <span className="field-token">
          <TokenIcon
            name={
              yieldTrade?.side === "Sell"
                ? yieldTrade.market.tokenName
                : order?.inputSymbol || preview?.inputSymbol || input.symbol
            }
            className="inline-token"
          />{" "}
          {tokenLabel(order?.inputSymbol || preview?.inputSymbol || input.symbol)}
        </span>
        <input
          inputMode="decimal"
          value={amount}
          placeholder="0.00"
          disabled={busy || lockAmount}
          onChange={(e) => {
            setAmount(e.target.value);
            setStatus("");
            setSignature("");
            setOrder(null);
            setPreview(null);
          }}
        />
      </label>
      {!yieldTrade && !lockedSwap && (
        <button
          className="reverse"
          aria-label="Reverse swap direction"
          disabled={busy}
          onClick={() => {
            setInputMint(outputMint);
            setOutputMint(inputMint);
            setStatus("");
            setSignature("");
            setOrder(null);
            setPreview(null);
          }}
        >
          ↓↑
        </button>
      )}
      <label>
        You receive{" "}
        <span className="field-token">
          <TokenIcon
            name={
              yieldTrade?.side === "Buy"
                ? yieldTrade.market.tokenName
                : order?.outputSymbol || preview?.outputSymbol || output.symbol
            }
            className="inline-token"
          />{" "}
          {tokenLabel(order?.outputSymbol || preview?.outputSymbol || output.symbol)}
        </span>
        <div className="output">
          {order
            ? fromRaw(order.outAmount, order.decimals ?? output.decimals)
            : preview
              ? fromRaw(preview.outAmount, preview.decimals ?? output.decimals)
              : "—"}
        </div>
      </label>
      {yieldTrade && (
        <p className="footnote">
          Settlement:{" "}
          {tokenLabel(order?.inputSymbol || preview?.inputSymbol || input.symbol)} →{" "}
          {tokenLabel(order?.outputSymbol || preview?.outputSymbol || output.symbol)}. Yield Rights
          purchases are deposited into your Exponent yield position; Yield Rights sales
          use that deposited balance.
        </p>
      )}
      <p className="footnote">
        {tokenLabel(order?.settlementNote || preview?.settlementNote)}
      </p>
      <dl className="details">
        {(order?.quoteValueLimit || preview?.quoteValueLimit) && (
          <div>
            <dt>
              {yieldTrade?.side === "Buy"
                ? "Maximum quote-value spend"
                : "Minimum quote-value receive"}
            </dt>
            <dd>
              {fromRaw(
                (order?.quoteValueLimit || preview?.quoteValueLimit)!,
                order?.decimals ?? preview?.decimals ?? output.decimals,
              )}{" "}
              {order?.quoteCurrency || preview?.quoteCurrency}
            </dd>
          </div>
        )}
        {order?.simulatedInAmount && (
          <div>
            <dt>Simulated token debit</dt>
            <dd>
              {fromRaw(
                order.simulatedInAmount,
                order.decimals ?? input.decimals,
              )}{" "}
              {tokenLabel(order.inputSymbol)}
            </dd>
          </div>
        )}
        {(order?.minOutAmount || preview?.minOutAmount) && (
          <div>
            <dt>
              {yieldTrade?.side === "Sell" &&
              (order?.quoteValueLimit || preview?.quoteValueLimit)
                ? "Minimum at current rate"
                : "Minimum receive"}
            </dt>
            <dd>
              {fromRaw(
                (order?.minOutAmount || preview?.minOutAmount)!,
                order?.decimals ?? preview?.decimals ?? output.decimals,
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>Slippage limit</dt>
          <dd>{slippage / 100}%</dd>
        </div>
        <div>
          <dt>Route</dt>
          <dd>{order?.router || preview?.router || "Awaiting quote"}</dd>
        </div>
        <div>
          <dt>Price impact</dt>
          <dd>
            {(order?.priceImpactPct ?? preview?.priceImpactPct) != null
              ? `${order?.priceImpactPct ?? preview?.priceImpactPct}%`
              : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Provider fee</dt>
          <dd>
            {order
              ? order.feeBps == null
                ? "Included in quote"
                : `${order.feeBps} bps`
              : preview
                ? preview.feeBps == null
                  ? "Included in quote"
                  : `${preview.feeBps} bps`
                : "—"}
          </dd>
        </div>
        <div>
          <dt>Signature fee (lamports)</dt>
          <dd>{order?.signatureFeeLamports ?? "—"}</dd>
        </div>
        <div>
          <dt>Priority fee (lamports)</dt>
          <dd>{order?.prioritizationFeeLamports ?? "—"}</dd>
        </div>
        <div>
          <dt>Quote validity</dt>
          <dd>
            {order
              ? expired
                ? "Expired — refresh quote"
                : `${Math.max(0, Math.ceil((order.expiresAt - now) / 1000))} seconds`
              : "30 seconds maximum"}
          </dd>
        </div>
      </dl>
      <button className="full" disabled={busy || !amount} onClick={readQuote}>
        Preview live quote
      </button>
      {publicKey ? (
        <>
          <button
            className="primary full"
            disabled={busy || !amount || (!!order && !signTransaction)}
            onClick={order && !expired ? execute : quote}
          >
            {busy
              ? "Processing…"
              : expired
                ? "Refresh expired quote"
                : order
                  ? "Approve trade in wallet"
                  : "Get executable quote"}
          </button>
          {order && (
            <button
              className="full"
              disabled={busy}
              onClick={() => setOrder(null)}
            >
              Discard quote
            </button>
          )}
        </>
      ) : (
        <WalletButton />
      )}
      {Math.abs(
        Number(order?.priceImpactPct ?? preview?.priceImpactPct ?? 0),
      ) >= 1 && (
        <p className="notice">
          High price impact: review the output carefully before signing.
        </p>
      )}
      <p className="transaction-status" role="status">
        {status ||
          "Preview a live quote, or connect a wallet for an executable, simulated quote. SOL is required for network fees."}
      </p>
      {publicKey && !signTransaction && (
        <p className="notice">
          This wallet does not support transaction signing. Connect a compatible
          Solana wallet.
        </p>
      )}
      {signature && (
        <OnchainReference value={signature}>
          View transaction receipt
        </OnchainReference>
      )}
      <p className="footnote">
        {yieldTrade
          ? "The quote includes pool trading fees. SOL is required for network fees and account rent. Orders expire after 30 seconds; only successfully simulated transactions can be signed."
          : "Jupiter keyless execution is enabled. Public rate limits apply; wait and retry if the provider is busy. SOL, USDC and discovered market assets are selectable. Execution requires a supported classic SPL token and a passing route simulation."}
      </p>
    </Panel>
  );
}

