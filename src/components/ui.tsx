"use client";
import { tokenLabel } from "@/lib/token-labels";
import { useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      {title && (
        <div className="panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function OnchainReference({
  value,
  children,
}: {
  value: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  return (
    <details className="onchain-reference">
      <summary>{children}</summary>
      <code
        style={{
          display: "block",
          overflowWrap: "anywhere",
          whiteSpace: "normal",
        }}
      >
        {value}
      </code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setCopyError(false);
          } catch {
            setCopyError(true);
          }
        }}
      >
        Copy onchain reference
      </button>
      <span role="status">
        {copyError
          ? "Select the reference above to copy it."
          : copied
            ? "Copied"
            : ""}
      </span>
    </details>
  );
}
export function State({
  title,
  detail,
  retry,
}: {
  title: string;
  detail?: string;
  retry?: () => void;
}) {
  return (
    <div className="empty" role="status">
      <strong>{tokenLabel(title)}</strong>
      {detail && <p>{tokenLabel(detail)}</p>}
      {retry && (
        <button onClick={retry}>
          <RefreshCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
}
export function Title({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
export function RiskNote() {
  return (
    <div className="risk-note">
      Market operations carry contract, liquidity and underlying asset risk.{" "}
      <Link href="/risks">Read the risk framework ↗</Link>
    </div>
  );
}
export function LoadingRows() {
  return (
    <div aria-label="Loading market data" className="skeletons">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i}>
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

