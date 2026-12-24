import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

async function clearSearch() {
  const input = page.locator('.search-input').first()
  await input.fill('')
  await page.waitForTimeout(400)
}

async function openCatalog() {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.waitForTimeout(2500)
}

async function clickGroupCard(title) {
  await page.evaluate((name) => {
    const card = [...document.querySelectorAll('.group-card')].find((node) => node.innerText.split('\n')[0] === name)
    card?.click()
  }, title)
  await page.waitForTimeout(900)
}

async function topTooltip() {
  const tips = page.getByRole('tooltip')
  const count = await tips.count()
  return tips.nth(Math.max(0, count - 1))
}

async function snapTooltipOnly(filename, hover) {
  await hover()
  await page.waitForTimeout(700)
  const tip = await topTooltip()
  await tip.waitFor({ state: 'visible', timeout: 30000 })
  await page.waitForTimeout(400)
  const path = `${outDir}/${filename}`
  await tip.screenshot({ path })
  console.log('wrote', path)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)
}

async function snapViewport(filename, hover) {
  await hover()
  await page.waitForTimeout(700)
  const tip = await topTooltip()
  await tip.waitFor({ state: 'visible', timeout: 30000 })
  await page.waitForTimeout(400)
  const path = `${outDir}/${filename}`
  await page.screenshot({ path, fullPage: false })
  console.log('wrote', path)
}

async function openCrafting(itemSearch) {
  await openCatalog()
  await clearSearch()
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.locator('.craft-helper').waitFor({ timeout: 60000 })
  if (itemSearch) {
    await page.locator('.search-input').first().fill(itemSearch)
    await page.waitForTimeout(1500)
  }
  const row = page.locator('.craft-row').first()
  await row.waitFor({ timeout: 60000 })
  await row.click()
  await page.waitForTimeout(500)
}

await openCrafting('frostbone shield')
const smallBone = page.locator('.craft-name').filter({ hasText: 'Small Bone' }).first()
await smallBone.waitFor({ timeout: 60000 })
await snapTooltipOnly('rich-tooltip-crafting-material-hover.png', async () => {
  await smallBone.hover({ force: true })
})
await snapTooltipOnly('rich-tooltip-material-with-acquisition.png', async () => {
  await smallBone.hover({ force: true })
})

await openCrafting('pheasant sotdae')
const rough = page.locator('.craft-name').filter({ hasText: 'Rough Bamboo Stalk' }).first()
await rough.waitFor({ timeout: 60000 })
await snapTooltipOnly('rich-tooltip-material-without-acquisition.png', async () => {
  await rough.hover({ force: true })
})

await openCrafting()
await page.locator('details.craft-price-rules').click()
await snapTooltipOnly('rich-tooltip-copper-coin.png', async () => {
  await page.locator('details.craft-price-rules .price-coin').first().hover({ force: true })
})
await snapTooltipOnly('rich-tooltip-silver-coin.png', async () => {
  await page.locator('details.craft-price-rules .price-coin').nth(1).hover({ force: true })
})

await openCatalog()
await clearSearch()
for (const group of ['Weapons', 'Sword', 'T1']) {
  await clickGroupCard(group)
}
const ancientRow = page.locator('[data-detail-trigger]').filter({ hasText: 'Ancient Bamboo Stalk' }).first()
await ancientRow.waitFor({ timeout: 60000 })
await ancientRow.hover()
await page.getByRole('tooltip').first().waitFor({ state: 'visible' })
await page.getByRole('button', { name: 'Pin tooltip' }).click()
await page.waitForTimeout(500)
const pinned = page.locator('.tooltip-layer.is-pinned').first()
const chip = pinned.locator('.refine-chip').filter({ hasText: 'Rough Bamboo Stalk' }).first()
await chip.waitFor({ timeout: 60000 })
await snapViewport('rich-tooltip-material-nested-over-pinned.png', async () => {
  await chip.hover({ force: true })
})

await openCrafting('filling knife')
const lentils = page.locator('.craft-note .craft-name').filter({ hasText: 'Lentils' }).first()
await lentils.waitFor({ timeout: 60000 })
await snapViewport('rich-tooltip-crafting-alternative-group-hover.png', async () => {
  await lentils.hover({ force: true })
})

await browser.close()