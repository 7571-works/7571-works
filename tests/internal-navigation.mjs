import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://localhost:3004";
const browser = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const routes = [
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
    "/settings",
    "/trade/7f1PgxY3kGsPqLAKpwcduZkcBEhpjMz7U1iJ4pcCCzDy",
  ];
  for (const route of routes) {
    const response = await page.goto(base + route);
    assert.equal(response.status(), 200, route);
    await page.locator("main").waitFor();
    const external = await page
      .locator("a[href]")
      .evaluateAll((nodes) =>
        nodes
          .filter(
            (n) =>
              /^https?:/.test(n.href) &&
              new URL(n.href).origin !== location.origin,
          )
          .map((n) => n.href),
      );
    assert.deepEqual(external, [], route);
    assert.equal(await page.locator('a[href*="github"]').count(), 0);
    console.log("Internal links:", route);
  }
  await page.getByRole("button", { name: "Tools", exact: false }).click();
  assert.equal(await page.locator('a[href*="github"]').count(), 0);
  await page.getByRole("button", { name: "Dismiss navigation" }).click();
  const ref = page.locator(".onchain-reference").first();
  await ref.waitFor({ timeout: 45000 });
  await ref.locator("summary").click();
  const value = await ref.locator("code").textContent();
  await ref.getByRole("button", { name: "Copy reference" }).click();
  await page.getByText("Copied", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    value,
  );
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Reference overflow " + width,
    );
  }
  assert.deepEqual(errors, []);
  console.log("Reference disclosure and clipboard passed; zero page errors.");
} finally {
  await browser.close();
}

