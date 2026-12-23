/**
 * Screenshots for PR #2 defect verification (desktop + ~900px).
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const ARTIFACTS = '/opt/cursor/artifacts'
mkdirSync(ARTIFACTS, { recursive: true })
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173'

async function snap(page, name, width) {
  await page.setViewportSize({ width, height: 900 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${ARTIFACTS}/${name}`, fullPage: true })
  console.error('wrote', `${ARTIFACTS}/${name}`, `width=${width}`)
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

async function openCrafting(search) {
  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 120_000 })
  await page.locator('.search-input').first().fill(search)
  await page.waitForTimeout(1000)
  await page.getByRole('button', { name: 'Crafting helper' }).click({ force: true })
  await page.locator('.craft-helper').waitFor({ timeout: 60_000 })
}

for (const width of [1280, 900]) {
  await openCrafting('honey tea')
  const row = page.locator('.craft-row').filter({ hasText: 'Honey Tea' }).first()
  await row.click()
  await page.getByText(/Buy from vendor/i).first().waitFor({ timeout: 60_000 })
  const vendorRows = await page.locator('.craft-price-kinds-item .craft-vendor-pairs li').count()
  if (vendorRows > 5) throw new Error(`Honey Tea item Buy from vendor shows too many rows: ${vendorRows}`)
  await snap(page, `honey-tea-crafting-${width}.png`, width)

  await openCrafting('brimstone')
  await page.locator('.craft-row').filter({ hasText: /^Brimstone$/ }).first().click()
  await page.waitForTimeout(800)
  await snap(page, `brimstone-catalog-craft-${width}.png`, width)

  await openCrafting('honey')
  await page.locator('.craft-row').filter({ hasText: /^Honey$/ }).first().click()
  await page.waitForTimeout(800)
  await snap(page, `honey-material-craft-${width}.png`, width)

  await openCrafting('grilled meat')
  await page.locator('.craft-row').filter({ hasText: /Grilled Meat/i }).first().click()
  await page.waitForTimeout(800)
  await snap(page, `grilled-meat-sell-${width}.png`, width)
}

await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.setViewportSize({ width: 1280, height: 900 })
await page.locator('.search-input').first().fill('ancient shield')
await page.waitForTimeout(1000)
await page.getByRole('button', { name: /compare|pin/i }).first().click({ timeout: 5000 }).catch(() => {})
await page.keyboard.press('Escape')
await page.locator('.search-input').first().fill('demeniss royal guard shield')
await page.waitForTimeout(800)
await page.screenshot({ path: `${ARTIFACTS}/shield-comparison-prep.png`, fullPage: true })
console.error('Manual comparison: pin Ancient Shield and Demeniss Royal Guard Shield in UI for full compare shot')

await browser.close()
console.log(JSON.stringify({ artifactsDir: ARTIFACTS }, null, 2))