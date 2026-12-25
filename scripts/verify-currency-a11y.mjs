import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage({ viewport: { width: 1440, height: 900 } })

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180_000 })
  await page.locator('.search-input').first().waitFor({ timeout: 120_000 })
}

async function expandSearchResults() {
  for (let attempt = 0; attempt < 14; attempt += 1) {
    if ((await page.locator('.item-row').count()) > 0) return
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) return
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
}

async function search(query) {
  const searchInput = page.locator('.search-input').first()
  await searchInput.fill('')
  await page.waitForTimeout(250)
  await searchInput.fill(query)
  await page.waitForTimeout(3200)
  await expandSearchResults()
}

async function openItemTooltip(query, exactName) {
  await search(query)
  const rows = page.locator('.item-row')
  const count = await rows.count()
  for (let index = 0; index < count; index += 1) {
    const lines = (await rows.nth(index).innerText())
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const primary = lines.find((line) => line !== '—' && line !== 'Any')
    if (primary === exactName) {
      await rows.nth(index).scrollIntoViewIfNeeded()
      await rows.nth(index).hover({ force: true })
      await page.waitForTimeout(900)
      await page.getByRole('button', { name: 'Pin tooltip' }).last().click({ force: true })
      await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
      return
    }
  }
  throw new Error(`Item not found: ${exactName}`)
}

await ready()
await openItemTooltip('acria-sword', 'Acria Sword')

const pinned = page.locator('.tooltip-layer.is-pinned').last()
await pinned.waitFor({ state: 'visible', timeout: 30_000 })

const buySellText = await pinned.locator('.section-vendor-price, .stats-chip').allTextContents()
const detailPrices = await pinned.locator('.price').allTextContents()
const combined = [...buySellText, ...detailPrices].join(' ')
if (!/silver/i.test(combined)) {
  throw new Error(`Expected Buy/Sell prices to include "silver" in text content, got: ${combined}`)
}
console.log('Verified price text includes silver:', detailPrices)

await pinned.screenshot({ path: `${outDir}/price-detail-card.png` })
console.log('wrote price-detail-card.png')

await pinned.evaluate((el) => {
  el.scrollTop = 0
  el.scrollIntoView({ block: 'center', inline: 'nearest' })
})
await page.waitForTimeout(400)
const silverCoin = pinned.locator('.section-vendor-price .price-coin-tip').first()
const coinCount = await silverCoin.count()
if (coinCount === 0) {
  throw new Error('No silver coin on vendor price row')
}
await page.evaluate(() => {
  const panel = [...document.querySelectorAll('.tooltip-layer.is-pinned')].at(-1)
  const coin = panel?.querySelector('.section-vendor-price .price-coin-tip')
  coin?.dispatchEvent(new PointerEvent('click', { bubbles: true }))
})
await page.waitForTimeout(700)
const currencyTip = page.locator('.tooltip-layer.is-pinned').last()
await currencyTip.waitFor({ state: 'visible', timeout: 30_000 })
const tooltipText = await currencyTip.innerText()
if (/100\s*copper\s*=\s*1\s*silver/i.test(tooltipText)) {
  throw new Error('Silver tooltip still shows conversion copy')
}
if (!tooltipText.includes('1510') && !/\d{3,}/.test(tooltipText)) {
  console.warn('Tooltip raw copper digits:', tooltipText)
}
await currencyTip.screenshot({ path: `${outDir}/silver-tooltip-raw-copper.png` })
console.log('wrote silver-tooltip-raw-copper.png')

await browser.close()