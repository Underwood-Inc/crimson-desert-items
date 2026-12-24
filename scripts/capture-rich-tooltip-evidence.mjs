import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })

async function snapTooltip(filename, hover) {
  await hover()
  await page.waitForTimeout(700)
  const tip = page.getByRole('tooltip').last()
  await tip.waitFor({ state: 'visible', timeout: 30000 })
  await page.waitForTimeout(400)
  const path = `${outDir}/${filename}`
  await tip.screenshot({ path })
  console.log('wrote', path)
  await page.mouse.move(4, 4)
  await page.waitForTimeout(400)
}

async function openCrafting() {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.locator('.craft-helper').waitFor({ timeout: 60000 })
  await page.locator('details.craft-price-rules').click()
  await page.waitForTimeout(400)
}

await openCrafting()
await snapTooltip('rich-tooltip-copper-coin.png', async () => {
  const coin = page.locator('details.craft-price-rules .price-coin').first()
  await coin.scrollIntoViewIfNeeded()
  await coin.hover({ force: true })
})

await snapTooltip('rich-tooltip-silver-coin.png', async () => {
  const coin = page.locator('details.craft-price-rules .price-coin').nth(1)
  await coin.scrollIntoViewIfNeeded()
  await coin.hover({ force: true })
})

async function materialTooltipViaCatalog(query, filename) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500)
  await page.locator('.search-input').first().fill(`"${query}"`)
  await page.waitForTimeout(1800)
  const materials = page.locator('.group-card').filter({ hasText: /^Materials$/ })
  if ((await materials.count()) > 0) {
    await materials.first().click()
    await page.waitForTimeout(1200)
  }
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if ((await page.locator('[data-detail-trigger]').count()) > 0) break
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) break
    await card.click()
    await page.waitForTimeout(900)
  }
  const itemRow = page.locator('[data-detail-trigger]').first()
  await itemRow.waitFor({ timeout: 60000 })
  await itemRow.hover()
  await page.getByRole('tooltip').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: 'Pin tooltip' }).click()
  await page.waitForTimeout(500)
  const chip = page.getByRole('tooltip').locator('.refine-chip').first()
  await chip.waitFor({ timeout: 60000 })
  await snapTooltip(filename, async () => {
    await chip.hover({ force: true })
  })
}

await materialTooltipViaCatalog('small bone', 'rich-tooltip-material-with-acquisition.png')
await materialTooltipViaCatalog('ancient bamboo stalk', 'rich-tooltip-material-without-acquisition.png')

await browser.close()