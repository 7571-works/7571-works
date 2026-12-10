import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const base = process.env.TEST_URL || "http://localhost:3000";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await fs.mkdir(".research/screens", { recursive: true });
try {
  for (const route of [
    "/",
    "/markets",
    "/trade",
    "/earn",
    "/strategies",
    "/rates",
    "/analytics",
    "/portfolio",
    "/activity",
    "/watchlist",
    "/docs",
    "/risks",
    "/settings",
    "/privacy",
    "/terms",
  ]) {
    const r = await page.goto(base + route, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200, route);
    await page.locator("h1:visible").waitFor();
    assert.equal(await page.locator("h1:visible").count(), 1, route);
    console.log("Route OK", route);
  }
  await page.goto(base + "/markets", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelectorAll("tbody tr").length > 0,
    null,
    { timeout: 25000 },
  );
  const count = await page.locator("tbody tr").count();
  assert.ok(count > 0);
  console.log("Live markets", count);
  const marketName = await page.locator(".market-name b").first().innerText();
  await page
    .getByRole("textbox", { name: "Search markets" })
    .fill("not-a-real-asset");
  await page.getByText("No markets match these filters.").waitFor();
  await page.getByRole("textbox", { name: "Search markets" }).fill(marketName);
  assert.ok((await page.locator("tbody tr").count()) > 0);
  await page.locator("button.star").first().click();
  await page.goto(base + "/watchlist", { waitUntil: "domcontentloaded" });
  await page.locator("tbody tr").first().waitFor();
  assert.ok((await page.locator("tbody tr").count()) > 0);
  console.log("Search and watchlist OK");
  await page.goto(base + "/trade", { waitUntil: "domcontentloaded" });
  await page.screenshot({
    path: ".research/screens/trade-desktop.png",
    fullPage: true,
  });
  await page.goto(base + "/portfolio", { waitUntil: "domcontentloaded" });
  assert.ok(await page.getByText("Your yield story starts here.").isVisible());
  console.log("Disconnected portfolio OK");
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/", { waitUntil: "domcontentloaded" });
    assert.ok(
      await page
        .getByRole("heading", { name: "Trade the Future of Yield." })
        .isVisible(),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Home overflow " + width,
    );
    await page.locator("tbody tr").first().waitFor();
    await page.screenshot({
      path: `.research/screens/home-${width}.png`,
      fullPage: true,
    });
    await page.goto(base + "/markets", { waitUntil: "domcontentloaded" });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Markets overflow " + width,
    );
    await page.screenshot({
      path: `.research/screens/markets-${width}.png`,
      fullPage: true,
    });
  }
  await page.getByRole("button", { name: "Open menu" }).click();
  assert.ok(await page.locator(".sidebar.open").isVisible());
  await page.getByRole("button", { name: "Close menu" }).click();
  console.log("Mobile navigation OK");
  assert.deepEqual(errors, []);
  console.log("No uncaught browser errors");
  const network = await page.request.get(base + "/api/network");
  console.log("RPC network", network.status(), await network.text());
  const quote = await page.request.post(base + "/api/swap/order", {
    data: {
      inputMint: "So11111111111111111111111111111111111111112",
      outputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      amount: "10000",
      taker: "11111111111111111111111111111111",
      slippageBps: 50,
    },
  });
  console.log("No-funds quote gate", quote.status(), await quote.text());
} finally {
  await browser.close();
}
