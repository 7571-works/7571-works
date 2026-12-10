// Test-only Wallet Standard fixture. It never signs or sends a transaction.
import { chromium } from "@playwright/test";
import { Keypair } from "@solana/web3.js";
import assert from "node:assert/strict";
const publicKey = Keypair.generate().publicKey;
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage();
  await page.addInitScript(
    ({ address, bytes }) => {
      const listeners = new Set();
      const account = {
        address,
        publicKey: new Uint8Array(bytes),
        chains: ["solana:mainnet"],
        features: ["solana:signTransaction"],
      };
      let accounts = [];
      const wallet = {
        version: "1.0.0",
        name: "7571 Works Test Wallet",
        icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
        chains: ["solana:mainnet"],
        get accounts() {
          return accounts;
        },
        features: {
          "standard:connect": {
            version: "1.0.0",
            connect: async () => {
              accounts = [account];
              listeners.forEach((fn) => fn({ accounts }));
              return { accounts };
            },
          },
          "standard:disconnect": {
            version: "1.0.0",
            disconnect: async () => {
              accounts = [];
              listeners.forEach((fn) => fn({ accounts }));
            },
          },
          "standard:events": {
            version: "1.0.0",
            on: (event, fn) => {
              listeners.add(fn);
              return () => listeners.delete(fn);
            },
          },
          "solana:signTransaction": {
            version: "1.0.0",
            supportedTransactionVersions: ["legacy", 0],
            signTransaction: async () => {
              throw Error("Signing disabled in the test fixture");
            },
          },
        },
      };
      const register = (api) => api.register(wallet);
      window.addEventListener("wallet-standard:app-ready", (e) =>
        register(e.detail),
      );
      window.dispatchEvent(
        new CustomEvent("wallet-standard:register-wallet", {
          detail: register,
        }),
      );
    },
    { address: publicKey.toBase58(), bytes: [...publicKey.toBytes()] },
  );
  await page.goto(
    (process.env.TEST_URL || "http://localhost:3000") + "/portfolio",
  );
  await page.getByRole("button", { name: "Select Wallet" }).first().click();
  await page.getByRole("button", { name: "7571 Works Test Wallet" }).click();
  await page.getByText("Native SOL", { exact: true }).count();
  await page
    .getByText("Available SOL", { exact: true })
    .waitFor({ timeout: 30000 });
  assert.ok(await page.getByText("Export CSV", { exact: true }).isVisible());
  await page.locator(".wallet-adapter-button-trigger").first().click();
  await page.getByRole("menuitem", { name: "Disconnect" }).click();
  await page.getByText("Your yield story starts here.").waitFor();
  console.log(
    "Wallet Standard test adapter connect, live portfolio read and disconnect passed. No signing performed.",
  );
} finally {
  await browser.close();
}
