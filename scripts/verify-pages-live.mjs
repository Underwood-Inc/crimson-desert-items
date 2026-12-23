import { chromium } from 'playwright';

const url = 'https://underwood-inc.github.io/crimson-desert-items/';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.goto(url, { waitUntil: 'networkidle', timeout: 120_000 });

const title = await page.title();
const hasSearchSvg = await page.locator('.search-icon svg').count();
const craftingBtn = page.getByRole('button', { name: 'Crafting helper' });
await craftingBtn.click();
await page.waitForSelector('.craft-layout', { timeout: 60_000 });

const summaryText = await page.locator('.craft-summary, .summary-panel, [class*="craft"]').first().textContent().catch(() => '');
const bodyText = await page.locator('body').innerText();
const completeMatch = bodyText.match(/(\d+)\s+complete/i) ?? bodyText.match(/complete[:\s]+(\d+)/i);

const amaranth = page.getByRole('button', { name: /Amaranth/i }).first();
let amaranthVendors = null;
if (await amaranth.count()) {
  await amaranth.hover();
  await page.waitForTimeout(400);
  const tooltip = page.locator('.tooltip-layer:visible, [role="tooltip"]:visible').first();
  amaranthVendors = (await tooltip.textContent().catch(() => '')).slice(0, 500);
}

console.log(JSON.stringify({
  title,
  assetScript: await page.locator('script[src*="assets/index"]').getAttribute('src'),
  hasSearchSvg,
  completeMatch: completeMatch?.[0] ?? null,
  completeCount: completeMatch?.[1] ?? null,
  craftingSnippet: bodyText.match(/1,?648[\s\S]{0,120}/)?.[0] ?? bodyText.slice(0, 400),
  amaranthVendorsSnippet: amaranthVendors,
  consoleErrors: errors.slice(0, 5),
}, null, 2));

await browser.close();