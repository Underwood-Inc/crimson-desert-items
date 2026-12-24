import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'
const outDir = '/opt/cursor/artifacts'
const items = [
  { id: 'rend-iii', query: 'Rend III' },
  { id: 'shred-i', query: 'Shred I' },
  { id: 'shred-ii', query: 'Shred II' },
  { id: 'shred-iii', query: 'Shred III' },
  { id: 'materials-five-candle-candelabra', query: 'Five-Candle Candelabra' },
  { id: 'architects-leather-gloves', query: "Architect's Leather Gloves" },
  { id: 'awakened-spirit', query: 'Awakened Spirit' },
  { id: 'crossroads-necklace', query: 'Crossroads Necklace' },
]

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120000 })
}

async function openItem(query) {
  await ready()
  const search = page.locator('.search-input').first()
  await search.fill(query)
  await page.waitForTimeout(1200)
  const row = page.locator('[data-detail-trigger]').filter({ hasText: query }).first()
  await row.waitFor({ timeout: 60000 })
  await row.click()
  await page.waitForTimeout(800)
}

for (const { id, query } of items) {
  await openItem(query)
  const soldBy = page.locator('.catalog-detail-section').filter({ hasText: /^Sold By$/ }).first()
  const path = `${outDir}/sold-by-${id}.png`
  if ((await soldBy.count()) > 0) {
    await soldBy.screenshot({ path })
  } else {
    await page.locator('.item-detail-panel, .catalog-detail').first().screenshot({ path })
  }
  console.log('wrote', path)
  const text = await page.locator('.item-detail-panel, .catalog-detail').first().innerText()
  console.log('---', id, 'Sold By excerpt ---')
  const idx = text.indexOf('Sold By')
  console.log(idx >= 0 ? text.slice(idx, idx + 1200) : text.slice(0, 800))
}

await browser.close()