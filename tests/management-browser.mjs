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
  page.on("response", async (response) => {
    if (response.url().includes("/api/positions")) {
      const body = await response.json();
      console.log(
        "Position API",
        response.status(),
        body.error || body.simulation || "balances loaded",
      );
    }
  });
  page.on("pageerror", (error) => console.log("Page error:", error.message));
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
      "/trade/" +
      (process.env.MATURED_ONLY
        ? "66R3TcKjaUqxQwYV31BS4nD2s7YH4V7ENuvdwYbQMXCm"
        : process.env.LP_REWARD_ONLY
          ? "Cmry6B5824MGAKrtL2u7YG9PiLZLoTBWs8hVaCJeUFaH"
          : "7f1PgxY3kGsPqLAKpwcduZkcBEhpjMz7U1iJ4pcCCzDy"),
  );
  console.log("Trading page loaded");
  await page.getByRole("button", { name: "Select Wallet" }).first().click();
  await page.getByRole("button", { name: "7571 Works Test Wallet" }).click();
  console.log("Wallet fixture connected");

  const panel = page.locator(".panel").filter({
    has: page.getByRole("heading", { name: "Manage positions", exact: true }),
  });
  for (const operation of process.env.LAYOUT_ONLY
    ? []
    : process.env.MATURED_ONLY
      ? ["withdraw"]
      : process.env.LP_REWARD_ONLY
        ? ["lp-reward"]
        : ["split", "deposit", "withdraw", "lp-fees", "claim"]) {
    await panel
      .getByLabel("Operation", { exact: true })
      .selectOption(operation);
    if (operation === "withdraw") {
      await panel.getByLabel("Withdraw percentage").fill("0.1");
    } else if (!["claim", "lp-fees", "lp-reward"].includes(operation)) {
      await panel
        .locator("input")
        .first()
        .fill(operation === "deposit" ? "0.01" : "0.001");
    }
    if (operation === "deposit") {
      await panel.getByLabel("Lower APY (%)", { exact: true }).fill("12");
      await panel.getByLabel("Upper APY (%)", { exact: true }).fill("19");
    }
    await panel
      .getByRole("button", { name: "Simulate operation", exact: true })
      .click();
    if (operation === "claim") {
      await panel
        .getByRole("status")
        .filter({ hasText: /nothing|no .*interest|no .*claim|no .*balance/i })
        .waitFor();
      console.log(
        "Claim empty state:",
        await panel.getByRole("status").innerText(),
      );
      continue;
    }
    await panel
      .getByText(
        "Simulation passed. Review the balance changes before approving.",
      )
      .waitFor();
    await panel
      .getByRole("button", { name: "Approve operation in wallet" })
      .click();
    await panel.getByText("Signing disabled in the test fixture").waitFor();
    console.log(operation + " simulation and wallet rejection passed");
  }
  if (!process.env.LP_REWARD_ONLY && !process.env.MATURED_ONLY) {
    await panel
      .getByLabel("Operation", { exact: true })
      .selectOption("lp-reward");
    await panel.getByLabel("LP reward", { exact: true }).waitFor();
    assert.equal(
      await panel
        .getByRole("button", { name: "Simulate operation", exact: true })
        .isDisabled(),
      true,
    );
  }
  assert.equal(executeRequests, 0);
  await panel
    .getByLabel("Operation", { exact: true })
    .selectOption(process.env.LP_REWARD_ONLY ? "lp-reward" : "withdraw");
  await panel.getByText("Wallet PT", { exact: true }).waitFor();
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.screenshot({
      path: ".research/screens/management-" + width + ".png",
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
    await panel.screenshot({
      path: ".research/screens/management-panel-" + width + ".png",
    });
  }
  await page
    .getByLabel("Open a vault, including matured positions")
    .fill("66R3TcKjaUqxQwYV31BS4nD2s7YH4V7ENuvdwYbQMXCm");
  await page.getByRole("button", { name: "Open vault", exact: true }).click();
  await page.getByText("This vault has matured.", { exact: false }).waitFor();
  await panel.getByLabel("Operation", { exact: true }).selectOption("redeem");
  await panel.getByLabel("PT to redeem").fill("0.001");
  assert.equal(
    await panel
      .getByRole("button", { name: "Simulate operation", exact: true })
      .isEnabled(),
    true,
  );
  console.log("Archived vault lookup and onchain maturity passed");
  console.log("No transactions submitted; responsive form passed");
} finally {
  await browser.close();
}
