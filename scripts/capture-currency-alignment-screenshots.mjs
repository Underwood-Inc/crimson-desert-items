import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const itemId = 'sorcerers-staff'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()

async function openItemDetails(viewport) {
  await page.setViewportSize(viewport)
  await page.goto(`${baseUrl.replace(/\/$/, '/')}#item=${itemId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 180_000,
  })
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 300_000 })
}

await openItemDetails({ width: 1280, height: 800 })
await page.screenshot({ path: `${outDir}/currency-desktop-details.png`, fullPage: true })

const metricsHeading = page.getByRole('heading', { name: /^Metrics$/i }).first()
if ((await metricsHeading.count()) > 0) {
  await metricsHeading.scrollIntoViewIfNeeded()
}
const sellLabel = page.locator('[class*="item-stat-row"], [class*="refine-stat"]').filter({ hasText: /sell price/i }).first()
const silverRow = page.locator('[class*="item-stat-row"]').filter({ hasText: 'Silver Price' }).first()
const refinement = page.getByRole('heading', { name: /^Refinement$/i }).first()
await sellLabel.scrollIntoViewIfNeeded().catch(() => {})
await silverRow.scrollIntoViewIfNeeded()
await refinement.scrollIntoViewIfNeeded().catch(() => {})
const box = await page.evaluate(() => {
  const pick = (text) =>
    Array.from(document.querySelectorAll('[class*="item-stat-row"], [class*="refine-stat"], section'))
      .find((el) => el.textContent?.includes(text))
  const sell = pick('Sell')
  const silver = pick('Silver Price')
  const refine = document.querySelector('section')?.parentElement
  const refineSection = Array.from(document.querySelectorAll('section, [class*="refinement"]')).find((el) =>
    /refinement/i.test(el.textContent ?? ''),
  )
  const rects = [sell, silver, refineSection].filter(Boolean).map((el) => el.getBoundingClientRect())
  if (rects.length === 0) return null
  const top = Math.min(...rects.map((r) => r.top)) - 24
  const bottom = Math.max(...rects.map((r) => r.bottom)) + 24
  const left = Math.min(...rects.map((r) => r.left)) - 24
  const right = Math.max(...rects.map((r) => r.right)) + 24
  return { x: Math.max(0, left), y: Math.max(0, top), width: right - left + 48, height: bottom - top + 48 }
})
if (box) {
  await page.screenshot({ path: `${outDir}/currency-economy-closeup.png`, clip: box })
} else {
  await silverRow.screenshot({ path: `${outDir}/currency-economy-closeup.png` })
}

await openItemDetails({ width: 393, height: 852 })
await page.screenshot({ path: `${outDir}/currency-mobile-393.png`, fullPage: true })

await page.getByRole('button', { name: 'Back to catalog' }).click()
await page.setViewportSize({ width: 1280, height: 800 })
await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 300_000 })
await page.waitForTimeout(1500)
let search = page.locator('#catalog-search, [class*="search-input"]').first()
if (!(await search.isVisible().catch(() => false))) {
  const open = page.getByRole('button', { name: 'Search & filters' })
  if ((await open.count()) > 0) {
    await open.click()
    await page.waitForTimeout(400)
    search = page.locator('#catalog-search, [class*="search-input"]').first()
  }
}
await search.fill("Sorcerer's Staff")
await page.waitForTimeout(2500)
const row = page.locator('[data-item-row]').first()
await row.locator('[data-detail-trigger]').hover()
await page.waitForTimeout(700)
await row.getByRole('button', { name: 'Pin floating card' }).click()
await page.waitForTimeout(700)
const tip = page.locator('[class*="tooltip-layer"]').last()
await tip.waitFor({ state: 'visible', timeout: 30_000 })
await tip.getByText('Silver Price').first().scrollIntoViewIfNeeded()
await tip.getByRole('heading', { name: /^Refinement$/i }).first().scrollIntoViewIfNeeded().catch(() => {})
await page.waitForTimeout(400)
await tip.screenshot({ path: `${outDir}/currency-floating-tooltip.png` })

await browser.close()
console.log('saved currency screenshots to', outDir)