// Test-only Wallet Standard fixture. It never signs or sends a transaction.
import { chromium } from "@playwright/test";
import { Keypair, PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
const publicKey = new PublicKey(process.env.SIMULATION_WALLET);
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
  page.setDefaultTimeout(90000);
  let executeRequests = 0;
  await page.route("**/api/swap/execute", (route) => {
    executeRequests++;
    return route.abort();
  });
  await page.goto(
    (process.env.TEST_URL || "http://localhost:3001") +
      "/trade/7f1PgxY3kGsPqLAKpwcduZkcBEhpjMz7U1iJ4pcCCzDy",
  );
  await page.getByRole("button", { name: "Select Wallet" }).first().click();
  await page.getByRole("button", { name: "7571 Works Test Wallet" }).click();
  for (const title of ["Buy PT", "Swap assets"]) {
    const panel = page
      .locator(".panel")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    await panel.locator("input[inputmode=decimal]").fill("0.001");
    await panel.getByRole("button", { name: "Get executable quote" }).click();
    await panel
      .getByText(
        "Simulation passed. Review the quote, then approve in your wallet.",
      )
      .waitFor();
    await panel
      .getByRole("button", { name: "Approve trade in wallet" })
      .click();
    await panel.getByText("Signing disabled in the test fixture").waitFor();
    console.log(title + " simulated and wallet rejection handled");
  }
  assert.equal(executeRequests, 0);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.screenshot({
      path: ".research/screens/trading-new-" + width + ".png",
      fullPage: true,
    });
    console.log(
      width,
      await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        overflow: [...document.querySelectorAll("*")]
          .filter(
            (e) =>
              !e.closest(".market-rail") &&
              e.getBoundingClientRect().right > innerWidth + 1,
          )
          .slice(-12)
          .map((e) => ({
            tag: e.tagName,
            cl: e.className,
            text: e.textContent?.slice(0, 60),
          })),
      })),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  console.log("No transactions submitted; responsive form passed");
} finally {
  await browser.close();
}
