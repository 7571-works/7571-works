"use client";

import { useState } from "react";
import tokenIcons from "@/lib/token-icons.json";

/** Official asset artwork shared by market, portfolio and trading views. */
export function TokenIcon({
  name,
  className = "token-icon",
  mint,
}: {
  name: string;
  mint?: string;
  className?: string;
}) {
  const normalized = name
    .trim()
    .replace(/^(PT|YT|LP|Principal|Yield Rights)[-\s]+/i, "")
    .split(/\s*\/\s*/)[0]
    .toLowerCase();
  const entries = Object.entries(tokenIcons);
  const icon =
    entries.find(
      ([, path]) => mint && path.split("/").pop()?.split(".")[0] === mint,
    )?.[1] ||
    entries.find(([symbol]) => symbol.toLowerCase() === normalized)?.[1];
  const [retried, setRetried] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span
      className={`${className}${icon && failed !== icon ? " token-art" : ""}`}
      aria-hidden="true"
    >
      {icon && failed !== icon ? (
        <img
          src={retried === icon ? `${icon}?retry=1` : icon}
          alt=""
          width={48}
          height={48}
          onError={() =>
            retried === icon ? setFailed(icon) : setRetried(icon)
          }
        />
      ) : (
        <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
          <circle
            cx="16"
            cy="16"
            r="12"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="m16 7 7 9-7 9-7-9Z M9 16h14"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      )}
    </span>
  );
}

