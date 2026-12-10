"use client";

import { useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletModalContext } from "@solana/wallet-adapter-react-ui";
import { ArrowUpRight, X } from "lucide-react";
import catalog from "../lib/wallet-catalog.json";

const normalized = (name: string) => name.toLowerCase().replace(/wallet|\s/g, "");

export function ModularWalletModalProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const { wallets, select, wallet: selected, connect, connecting } = useWallet();
  const available = wallets.filter(
    ({ readyState }) => readyState === "Installed" || readyState === "Loadable",
  );
  const missing = catalog.filter(
    (entry) => !available.some(({ adapter }) => normalized(adapter.name) === normalized(entry.name)),
  );
  const changeVisible = (open: boolean) => {
    if (open) {
      opener.current = document.activeElement as HTMLElement | null;
      setError("");
    }
    setVisible(open);
  };

  return (
    <WalletModalContext.Provider value={{ visible, setVisible: changeVisible }}>
      {children}
      <Dialog.Root open={visible} onOpenChange={changeVisible}>
        <Dialog.Portal>
          <Dialog.Overlay className="works-7571-wallet-overlay" />
          <Dialog.Content
            className="works-7571-wallet-dialog"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus();
            }}
          >
            <Dialog.Close className="works-7571-wallet-close" aria-label="Close wallet selection">
              <X size={18} />
            </Dialog.Close>
            <span className="works-7571-wallet-eyebrow">SOLANA WALLETS</span>
            <Dialog.Title>Connect your execution wallet</Dialog.Title>
            <Dialog.Description>
              Select a Solana wallet for market operations. Each transaction requires your approval.
            </Dialog.Description>
            {error && <p role="alert" className="works-7571-wallet-error">{error}</p>}
            <div className="works-7571-wallet-list">
              {available.length > 0 && <h3>Detected wallets</h3>}
              {available.map(({ adapter, readyState }) => (
                <button
                  key={adapter.name}
                  type="button"
                  className="works-7571-wallet-row"
                  disabled={connecting}
                  onClick={async () => {
                    setError("");
                    if (selected?.adapter.name === adapter.name) {
                      try {
                        if (!adapter.connected) await connect();
                        setVisible(false);
                      } catch (cause) {
                        setError(cause instanceof Error ? cause.message : "Unable to connect. Please try again.");
                      }
                    } else {
                      // WalletProvider autoConnect handles the newly selected adapter.
                      select(adapter.name);
                      setVisible(false);
                    }
                  }}
                >
                  <img src={adapter.icon} alt="" width={36} height={36} />
                  <span>{adapter.name}</span>
                  <small>{readyState === "Installed" ? "Detected" : "Connect"}</small>
                </button>
              ))}
              {missing.length > 0 && <h3>Explore compatible wallets</h3>}
              {missing.map((entry) => (
                <a
                  key={entry.name}
                  className="works-7571-wallet-row"
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img src={entry.icon} alt="" width={36} height={36} />
                  <span>{entry.name === "Trust" ? "Trust Wallet" : entry.name}</span>
                  <small>Get wallet <ArrowUpRight size={13} /></small>
                </a>
              ))}
            </div>
            <p className="works-7571-wallet-note">
              Backpack and other Wallet Standard wallets appear automatically when detected.
              On mobile, open this app inside your wallet’s browser.
            </p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </WalletModalContext.Provider>
  );
}

