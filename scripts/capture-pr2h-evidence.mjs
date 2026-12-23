import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const ARTIFACTS = '/opt/cursor/artifacts'
mkdirSync(ARTIFACTS, { recursive: true })
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'

const browser = await chromium.launch({ headless: true })

async function snap(page, file, width = 1280) {
  await page.setViewportSize({ width, height: 960 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${ARTIFACTS}/${file}`, fullPage: true })
  console.log('wrote', `${ARTIFACTS}/${file}`)
}

async function ready(page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
}

async function openItem(page, query) {
  const search = page.locator('.search-input').first()
  await search.fill('')
  await page.waitForTimeout(300)
  await search.fill(query)
  await page.waitForTimeout(2200)
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if ((await page.locator('.item-row').count()) > 0) break
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(1000)
  }
  const row = page.locator('.item-row').first()
  await row.waitFor({ timeout: 60_000 })
  await row.click()
  await page.waitForTimeout(800)
}

for (const width of [1280, 900]) {
  const page = await browser.newPage()
  await ready(page)
  await openItem(page, 'honey tea')
  await page.getByRole('button', { name: 'Crafting helper' }).click({ force: true })
  await page.locator('.craft-helper').waitFor()
  await page.locator('.craft-row').filter({ hasText: 'Honey Tea' }).click()
  await page.locator('.craft-price-kinds-item').waitFor()
  const itemVendors = await page.locator('.craft-price-kinds-item .craft-vendor-pairs li').count()
  if (itemVendors > 5) throw new Error(`Honey Tea item vendor rows: ${itemVendors}`)
  await snap(page, `honey-tea-crafting-detail-${width}.png`, width)
  await page.close()

  const detail = await browser.newPage()
  await ready(detail)
  await openItem(detail, 'brimstone')
  await snap(detail, `brimstone-item-detail-${width}.png`, width)
  await detail.close()

  const honey = await browser.newPage()
  await ready(honey)
  await openItem(honey, 'honey')
  await snap(honey, `honey-item-detail-${width}.png`, width)
  await honey.close()

  const grilled = await browser.newPage()
  await ready(grilled)
  await openItem(grilled, 'grilled meat')
  await snap(grilled, `grilled-meat-item-detail-${width}.png`, width)
  await grilled.close()
}

const compare = await browser.newPage({ viewport: { width: 1440, height: 960 } })
await ready(compare)
async function pin(name) {
  await openItem(compare, name)
  await compare.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 15_000 })
}
await pin('ancient shield')
await pin('demeniss royal guard shield')
await compare.locator('.tooltip-compare').first().click()
await compare.getByText('Pinned comparison').waitFor()
await compare.getByText(/Sell price|Recoverable buyback|Buy from vendor/i).first().waitFor()
await snap(compare, 'ancient-demeniss-comparison-1280.png', 1280)
await snap(compare, 'ancient-demeniss-comparison-900.png', 900)

await browser.close()