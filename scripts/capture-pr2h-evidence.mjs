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

async function snapPinnedTooltip(page, file, width = 1280) {
  await page.setViewportSize({ width, height: 960 })
  await page.waitForTimeout(400)
  const tip = page.locator('.tooltip-layer').filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) }).last()
  await tip.waitFor({ state: 'visible', timeout: 30_000 })
  await tip.scrollIntoViewIfNeeded()
  const scroll = tip.locator('.tooltip-scroll')
  if (await scroll.count()) {
    await scroll.evaluate((element) => {
      const soldBy = [...element.querySelectorAll('h3')].find((heading) => heading.textContent?.trim() === 'Sold By')
      if (soldBy) {
        soldBy.scrollIntoView({ block: 'start' })
      } else {
        element.scrollTop = element.scrollHeight
      }
    })
  }
  await page.waitForTimeout(300)
  await tip.screenshot({ path: `${ARTIFACTS}/${file}` })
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
  for (let attempt = 0; attempt < 14; attempt += 1) {
    if ((await page.locator('.item-row').count()) > 0) return
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) return
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
}

async function dismissTooltips(page) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const unpins = await page.getByRole('button', { name: 'Unpin tooltip' }).count()
    if (unpins === 0) break
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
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

async function search(page, query, options = {}) {
  const { keepPins = false } = options
  await leaveCraftingIfOpen(page)
  if (!keepPins) await dismissTooltips(page)
  const searchInput = page.locator('.search-input').first()
  await searchInput.fill('')
  await page.waitForTimeout(250)
  await searchInput.fill(query)
  await page.waitForTimeout(3200)
  await expandSearchResults(page)
}

/** Open a catalog item whose visible title is exactly `exactName` (not "Recipe: …"). */
async function openExactItem(page, query, exactName, options = {}) {
  await search(page, query, options)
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
      const row = rows.nth(index)
      await row.scrollIntoViewIfNeeded()
      for (let tryHover = 0; tryHover < 6; tryHover += 1) {
        await row.hover({ force: true })
        await row.dispatchEvent('pointerenter')
        await row.dispatchEvent('mouseenter')
        await page.waitForTimeout(900)
        if ((await page.locator('.tooltip-layer').count()) > 0) break
      }
      clicked = true
      break
    }
  }
  if (!clicked) {
    throw new Error(`No catalog item row titled ${exactName} after searching ${query}`)
  }
  const activeRow = page.locator('.item-row.is-active').last()
  if ((await activeRow.count()) > 0) {
    const box = await activeRow.boundingBox()
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }
  await page.waitForTimeout(400)
  await page.locator('.tooltip-layer').last().waitFor({ state: 'attached', timeout: 30_000 })
  await page.getByRole('button', { name: 'Pin tooltip' }).last().click({ force: true })
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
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
await leaveCraftingIfOpen(page)

const catalogPage = await browser.newPage()
await ready(catalogPage)
await openExactItem(catalogPage, 'honey-10033', 'Honey')
const honeyText = await catalogPage
  .locator('.tooltip-layer')
  .filter({ has: catalogPage.getByRole('button', { name: 'Unpin tooltip' }) })
  .last()
  .innerText()
if (/Vendor price \(silver\)/i.test(honeyText)) throw new Error('Honey still shows Vendor price (silver)')
if (!/Sell price/i.test(honeyText) || !/Buy from vendor/i.test(honeyText)) {
  throw new Error('Honey tooltip missing labeled prices')
}
await snapPinnedTooltip(catalogPage, 'honey-tooltip-1280.png', 1280)
await snapPinnedTooltip(catalogPage, 'honey-tooltip-900.png', 900)

await openExactItem(catalogPage, 'tough meat grilled', 'Grilled Meat')
const meatText = await catalogPage
  .locator('.tooltip-layer')
  .filter({ has: catalogPage.getByRole('button', { name: 'Unpin tooltip' }) })
  .last()
  .innerText()
if (!/Sell price/i.test(meatText) || !/Buy from vendor/i.test(meatText)) {
  throw new Error('Grilled Meat missing labeled sell/vendor prices')
}
if (/Vendor price \(silver\)/i.test(meatText)) throw new Error('Grilled Meat still mislabels vendor price')
await snapPinnedTooltip(catalogPage, 'grilled-meat-tooltip-1280.png', 1280)
await snapPinnedTooltip(catalogPage, 'grilled-meat-tooltip-900.png', 900)

await openExactItem(catalogPage, '@tools @"Fishing Rod"', 'Fishing Rod')
const fishingText = await catalogPage
  .locator('.tooltip-layer')
  .filter({ has: catalogPage.getByRole('button', { name: 'Unpin tooltip' }) })
  .last()
  .innerText()
if (!/Buy from vendor/i.test(fishingText)) throw new Error('Fishing Rod tooltip missing Buy from vendor labels')
if (/\bVendor price \(silver\)/i.test(fishingText)) throw new Error('Fishing Rod still shows Vendor price (silver)')
await snapPinnedTooltip(catalogPage, 'fishing-rod-tooltip-1280.png', 1280)
await snapPinnedTooltip(catalogPage, 'fishing-rod-tooltip-900.png', 900)


const compare = await browser.newPage({ viewport: { width: 1440, height: 960 } })
await ready(compare)
await openExactItem(compare, '"Ancient Shield"', 'Ancient Shield', { keepPins: true })
await openExactItem(compare, '"Demeniss Royal Guard Shield"', 'Demeniss Royal Guard Shield', { keepPins: true })
await compare.getByRole('button', { name: 'Compare' }).last().click({ force: true })
await compare.getByText('Pinned comparison').waitFor({ timeout: 30_000 })
await compare.getByRole('button', { name: 'Full cards' }).click({ force: true })
await compare.getByText('Buyback price', { exact: false }).first().waitFor({ timeout: 30_000 })
const recoverable = compare.getByText('Recoverable Items').first()
await recoverable.scrollIntoViewIfNeeded()
const buybackText = await compare.locator('.tooltip-compare, .compare-panel, body').last().innerText()
if (!/Buyback price/i.test(buybackText)) throw new Error('Comparison missing Buyback price label')
if (!/(1[,. ]?510|1510)/.test(buybackText)) {
  throw new Error(`Demeniss comparison missing 1,510 buyback; saw: ${buybackText.slice(0, 400)}`)
}
await snap(compare, 'demeniss-ancient-comparison-1280.png', 1280)
await snap(compare, 'demeniss-ancient-comparison-900.png', 900)

await browser.close()