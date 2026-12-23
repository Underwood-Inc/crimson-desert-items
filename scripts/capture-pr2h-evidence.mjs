import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const ARTIFACTS = '/opt/cursor/artifacts'
mkdirSync(ARTIFACTS, { recursive: true })
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'

const browser = await chromium.launch({ headless: true })

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function snap(page, file, width = 1280) {
  await page.setViewportSize({ width, height: 960 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${ARTIFACTS}/${file}`, fullPage: true })
  console.log('wrote', `${ARTIFACTS}/${file}`)
}

async function ready(page) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
      await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
      return
    } catch (error) {
      if (attempt === 4) throw error
      await page.waitForTimeout(1500)
    }
  }
}

async function expandSearchResults(page) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if ((await page.locator('.item-row').count()) > 0) return
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) return
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
}

async function dismissTooltips(page) {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  const unpinAll = page.getByRole('button', { name: 'Unpin tooltip' })
  while ((await unpinAll.count()) > 0) {
    await unpinAll.last().click({ force: true })
    await page.waitForTimeout(150)
  }
}

async function leaveCraftingIfOpen(page) {
  const back = page.getByRole('button', { name: 'Back to catalog' })
  if ((await back.count()) > 0) {
    await back.click({ force: true })
    await page.waitForTimeout(500)
  }
  await dismissTooltips(page)
}

async function search(page, query) {
  await leaveCraftingIfOpen(page)
  await dismissTooltips(page)
  const searchInput = page.locator('.search-input').first()
  await searchInput.fill('')
  await page.waitForTimeout(250)
  await searchInput.fill(query)
  await page.waitForTimeout(2400)
  await expandSearchResults(page)
}

/** Open a catalog item whose visible title is exactly `exactName` (not "Recipe: …"). */
async function openExactItem(page, query, exactName) {
  await search(page, query)
  const rows = page.locator('.item-row')
  const count = await rows.count()
  let clicked = false
  for (let index = 0; index < count; index += 1) {
    const lines = (await rows.nth(index).innerText())
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const primary = lines.find((line) => line !== '—' && line !== 'Any')
    if (primary === exactName) {
      await dismissTooltips(page)
      const row = rows.nth(index)
      await row.scrollIntoViewIfNeeded()
      await row.hover({ force: true })
      await page.waitForTimeout(200)
      await row.click({ force: true })
      clicked = true
      break
    }
  }
  if (!clicked) {
    throw new Error(`No catalog item row titled ${exactName} after searching ${query}`)
  }
  await page.waitForTimeout(600)
  const titledTooltip = page
    .locator('.tooltip-layer')
    .filter({ has: page.locator('h2', { hasText: exactName }) })
    .last()
  if ((await titledTooltip.count()) > 0) {
    await titledTooltip.locator('h2').getByText(exactName, { exact: true }).waitFor({ timeout: 30_000 })
    const pin = titledTooltip.getByRole('button', { name: 'Pin tooltip' })
    if ((await pin.count()) > 0) {
      await pin.click({ force: true })
      await page.waitForTimeout(300)
    }
  } else {
    await page.locator('.item-row.is-active').first().waitFor({ timeout: 10_000 })
    await page.waitForTimeout(800)
  }
}

async function openHoneyTeaCrafting(page) {
  await ready(page)
  await search(page, 'honey tea')
  await page.getByRole('button', { name: 'Crafting helper' }).click({ force: true })
  await page.locator('.craft-helper').waitFor()
  const row = page.locator('.craft-row').filter({ hasText: /^Honey Tea/ }).first()
  await row.click()
  await page.locator('.craft-price-kinds-item').waitFor({ timeout: 30_000 })
}

const page = await browser.newPage()
await openHoneyTeaCrafting(page)
const unstated = await page.getByText('Stored vendor price (unstated)').count()
if (unstated > 0) throw new Error('Honey Tea still shows stored vendor duplicate')
const sellHeadings = await page.getByRole('heading', { name: 'Sell price' }).count()
if (sellHeadings > 1) throw new Error(`Honey Tea shows Sell price heading ${sellHeadings} times`)
await snap(page, 'honey-tea-crafting-detail-1280.png', 1280)
await snap(page, 'honey-tea-crafting-detail-900.png', 900)

await openExactItem(page, '@tools @"Fishing Rod"', 'Fishing Rod')
await page
  .getByText(/Buy from vendor|Sold by/i)
  .first()
  .waitFor({ timeout: 8_000 })
  .catch(() => {})
await snap(page, 'fishing-rod-detail-1280.png', 1280)

await openExactItem(page, '@materials "Brimstone"', 'Brimstone')
await snap(page, 'brimstone-item-detail-1280.png', 1280)

await openExactItem(page, 'honey-10033', 'Honey')
await snap(page, 'honey-item-detail-1280.png', 1280)

await openExactItem(page, 'tough meat grilled', 'Grilled Meat')
await snap(page, 'grilled-meat-item-detail-1280.png', 1280)

async function pinCompareItem(page, query, exactName) {
  await search(page, query)
  const rows = page.locator('.item-row')
  const count = await rows.count()
  for (let index = 0; index < count; index += 1) {
    const lines = (await rows.nth(index).innerText())
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const primary = lines.find((line) => line !== '—' && line !== 'Any')
    if (primary !== exactName) continue
    const row = rows.nth(index)
    await row.scrollIntoViewIfNeeded()
    await row.click({ force: true })
    await page.waitForTimeout(800)
    await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 15_000 })
    return
  }
  throw new Error(`Could not pin ${exactName}`)
}

const compare = await browser.newPage({ viewport: { width: 1440, height: 960 } })
await ready(compare)
await pinCompareItem(compare, '"Ancient Shield"', 'Ancient Shield')
await pinCompareItem(compare, '"Demeniss Royal Guard Shield"', 'Demeniss Royal Guard Shield')
await compare.getByRole('button', { name: 'Compare' }).last().click({ force: true })
await compare.getByText('Pinned comparison').waitFor({ timeout: 30_000 })
await compare.getByRole('button', { name: 'Full cards' }).click({ force: true })
await compare.getByText('Buy from vendor', { exact: false }).first().waitFor({ timeout: 30_000 })
const buybackText = await compare.locator('body').innerText()
if (!/(1[,. ]?510|1510)/.test(buybackText)) {
  throw new Error(`Demeniss comparison missing 1,510 buyback; saw: ${buybackText.slice(0, 400)}`)
}
await snap(compare, 'demeniss-ancient-comparison-1280.png', 1280)

await browser.close()