import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base = process.env.TEST_URL || 'http://localhost:3000';
for (let attempt = 0; attempt < 60; attempt++) {
  try { if ((await fetch(base)).ok) break; } catch {}
  if (attempt === 59) throw Error('Server never became ready');
  await new Promise(resolve => setTimeout(resolve, 1000));
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
// No wallet extension, transaction signing, RPC calls, or user money in CI.
await page.route('**/api/markets', route => route.fulfill({ json: { markets: [], fetchedAt: new Date().toISOString(), source: 'CI fixture', rejected: 0 } }));
await page.route('**/api/network', route => route.fulfill({ json: { network: 'mainnet-beta', slot: 1, jupiterConfigured: false } }));
try {
  for (const route of ['/', '/markets', '/portfolio', '/strategies', '/settings', '/docs', '/stress']) {
    assert.equal((await page.goto(base + route)).status(), 200);
    await page.locator('h1:visible').waitFor();
  }
  await page.getByLabel('Current token price / quote units', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Severe stress', exact: true }).click();
  assert.equal(await page.getByLabel('Quote asset USD price change (%)', { exact: true }).inputValue(), '-30');
  await page.getByLabel('Position type', { exact: true }).selectOption('YT');
  await page.getByLabel('Assumed underlying APY (%)', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Hold to maturity', exact: true }).click();
  await page.getByRole('row').filter({ hasText: 'Your scenario' }).getByText('-100%', { exact: true }).waitFor();
  await page.getByLabel('Exit after days', { exact: true }).fill('-1');
  await page.getByRole('alert').filter({ hasText: 'Enter valid finite inputs.' }).waitFor();
  await page.getByRole('button', { name: 'Reset snapshot', exact: true }).click();
  await page.goto(base + '/liquidity');
  await page.getByRole('heading', { name: 'Liquidity Intel', exact: true }).waitFor();
  await page.getByText('No markets match', { exact: true }).waitFor();
  await page.getByLabel('Planned trade value', { exact: true }).fill('-1');
  await page.getByRole('alert').filter({ hasText: 'Enter a trade value greater than zero' }).waitFor();
  await page.getByLabel('Planned trade value', { exact: true }).fill('1000');
  await page.goto(base + '/treasury');
  await page.getByRole('heading', { name: 'Capital Planner', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Export treasury CSV', exact: true }).waitFor();
  await page.getByLabel('Allocation percent 1', { exact: true }).fill('90');
  await page.getByText('Check your treasury inputs', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Reset allocations', exact: true }).click();
  await page.getByLabel('Monthly operating spend', { exact: true }).fill('100000');
  await page.getByText('Month 1', { exact: true }).waitFor();
  await page.getByLabel('Planning asset', { exact: true }).selectOption('SOL');
  await page.getByRole('button', { name: 'Export treasury CSV', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  const trigger = await page.getByRole('button', { name: 'Tools', exact: true }).boundingBox();
  const menu = await page.locator('#all-navigation').boundingBox();
  assert.ok(Math.abs(menu.x - trigger.x) < 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#all-navigation').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  const mobile = await page.locator('#all-navigation').boundingBox();
  assert.ok(mobile.x >= 0 && mobile.x + mobile.width <= 390);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.deepEqual(errors, []);
} catch (error) {
  await fs.mkdir('.research', { recursive: true });
  await page.screenshot({ path: '.research/release-smoke.png' });
  throw error;
} finally { await browser.close(); }

