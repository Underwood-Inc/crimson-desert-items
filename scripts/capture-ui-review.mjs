import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180000 })
  await page.locator('.group-card, .item-row').first().waitFor({ timeout: 180000 })
}

async function snap(name) {
  const path = `${outDir}/${name}`
  await page.waitForTimeout(600)
  await page.screenshot({ path, fullPage: false })
  console.log('wrote', path)
}

async function openSearchItem(query, exactName) {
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
  const row = page.getByRole('button', { name: new RegExp(exactName, 'i') }).first()
  await row.waitFor({ timeout: 60000 })
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await page.waitForTimeout(700)
}

async function pinItem(query, exactName) {
  await openSearchItem(query, exactName)
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 10000 })
  await page.waitForTimeout(400)
}

await ready()

await pinItem('ancient-shield', 'Ancient Shield')
await pinItem('demeniss-royal-guard-shield', 'Demeniss Royal Guard Shield')
const pinnedCount = await page.getByRole('button', { name: 'Unpin tooltip' }).count()
if (pinnedCount < 2) throw new Error(`Expected 2 pinned tooltips, saw ${pinnedCount}`)
await page.locator('.tooltip-compare').first().click()
await page.getByText('Pinned comparison').waitFor({ timeout: 30000 })
await page.getByText('Leore').first().waitFor()
await page.getByText(/Sell price/i).first().waitFor()
const socketPill = page.locator('.compare-card').filter({ hasText: 'Ancient Shield' }).locator('.chip-row .chip')
const socketPillCount = await socketPill.filter({ hasText: /2 \/ 2 sockets/ }).count()
if (socketPillCount > 0) throw new Error('Sockets still rendered as chips in compare')
await snap('shield-comparison.png')

const ancientCard = page.locator('.compare-card').filter({ hasText: 'Ancient Shield' }).first()
await ancientCard.getByRole('heading', { name: 'Sold By' }).scrollIntoViewIfNeeded()
await ancientCard.locator('.section-vendor-row').first().waitFor()
await snap('vendor-section-sold-by.png')

await ancientCard.getByRole('heading', { name: 'Crafting Recipes' }).scrollIntoViewIfNeeded()
await ancientCard.locator('.recipe-ingredient-list').waitFor()
await ancientCard.getByText('Abyss Cell').waitFor()
await ancientCard.locator('.recipe-ingredient-qty', { hasText: '×20' }).waitFor()
await snap('crafting-recipe-ancient-shield.png')

const recoverablePrice = ancientCard
  .locator('.section-vendor-price')
  .filter({ hasText: /Sell price|Buy from vendor/ })
  .first()
await ancientCard.getByRole('heading', { name: 'Recoverable Items' }).scrollIntoViewIfNeeded()
await recoverablePrice.scrollIntoViewIfNeeded()
await snap('recoverable-sell-and-vendor-price.png')

await page.getByRole('button', { name: /Close comparison/i }).click()
const mainSearch = page.locator('.search-input').first()
await mainSearch.fill('ancient shield')
await page.waitForTimeout(1200)
await page.getByRole('button', { name: 'Crafting helper' }).click({ force: true })
await page.locator('.craft-helper').waitFor()
const ancientCraftRow = page.locator('.craft-row').filter({ hasText: 'Ancient Shield' }).first()
await ancientCraftRow.scrollIntoViewIfNeeded()
await ancientCraftRow.click()
await page.getByText(/Abyss Cell/i).first().waitFor({ timeout: 60000 })
await page.getByText(/Listed and sell price/i).first().waitFor({ timeout: 60000 })
await page.getByText(/not a vendor buy price/i).first().waitFor({ timeout: 60000 })
const abyssPrices = await page
  .locator('.craft-material')
  .filter({ hasText: 'Abyss Cell' })
  .locator('.craft-price-kind-row .price')
  .count()
if (abyssPrices > 1) throw new Error('Abyss Cell shows duplicate price amounts')
const thglLabel = await page.getByText('th.gl listed price').count()
if (thglLabel > 0) throw new Error('Internal th.gl listed label visible in crafting helper')
const duplicateCraftNote = await page
  .locator('.craft-material')
  .filter({ hasText: 'Abyss Cell' })
  .getByText(/Craft cost stays unknown: only a listed price/i)
  .count()
if (duplicateCraftNote > 0) throw new Error('Duplicate craft-cost note on Abyss Cell')
await page.getByText(/Material line cost: unknown/i).first().waitFor({ timeout: 60000 })
await snap('crafting-helper-ancient-shield-detail.png')

await page.goto(baseUrl, { waitUntil: 'networkidle' })
await ready()
await openSearchItem('black-lion-earring', 'Black Lion Earring')
await page.getByText(/Recoverable buyback price/i).last().waitFor({ timeout: 30000 })
await page.getByText(/Buy from vendor/i).last().waitFor({ timeout: 30000 })
await snap('black-lion-earring-recoverable.png')

await browser.close()