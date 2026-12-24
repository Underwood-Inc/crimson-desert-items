import { chromium } from 'playwright'
import { mkdir, stat } from 'node:fs/promises'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'

const itemIds = [
  'sighting-of-the-golden-jewel-beetle',
  'varnian-dagger',
]

const catalog = new SqliteItemCatalog(
  openNodeSqlite('./public/data/crimson-desert-items.sqlite'),
)

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage({ viewport: { width: 1400, height: 1000 } })

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.locator('.search-input').first().waitFor({ timeout: 180000 })
}

function categoryAtToken(category) {
  const slug = category.trim().toLowerCase().replace(/\s+/g, '-')
  return `@${slug}`
}

async function drillCategoryGroup(category) {
  const label = category.trim().replace(/\b\w/g, (char) => char.toUpperCase())
  const card = page.locator('.group-card').filter({ hasText: new RegExp(`\\b${label}\\b`) })
  if ((await card.count()) > 0) {
    await card.first().click()
    await page.waitForTimeout(900)
  }
}

function rowButtonForExactName(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return page.locator('.item-name', { hasText: new RegExp(`^${escaped}$`) }).first().locator(
    'xpath=ancestor::button[@data-detail-trigger][1]',
  )
}

async function clickGroupPath(indices) {
  for (const index of indices) {
    await page.locator('.group-card').nth(index).click()
    await page.waitForTimeout(700)
  }
}

async function findItemGroupPath(name, searchQuery, prefix = []) {
  await ready()
  await page.locator('.search-input').first().fill(searchQuery)
  await page.waitForTimeout(2200)
  await clickGroupPath(prefix)
  if ((await rowButtonForExactName(name).count()) > 0) return prefix
  const cards = page.locator('.group-card')
  const count = await cards.count()
  for (let index = 0; index < count; index += 1) {
    const path = await findItemGroupPath(name, searchQuery, [...prefix, index])
    if (path) return path
  }
  return null
}

async function findItemRow(name, searchQuery) {
  const path = await findItemGroupPath(name, searchQuery)
  if (!path) return null
  const button = rowButtonForExactName(name)
  await button.scrollIntoViewIfNeeded()
  return button
}

async function openItemByName(name, item) {
  const category = item.category
  const sub = item.subcategory?.trim()
  const queries = [
    `${categoryAtToken(category)} "${name}"`,
    sub ? `${categoryAtToken(sub)} "${name}"` : null,
    `"${name}"`,
    `${categoryAtToken(category)} ${name.split(' ').pop()}`,
    sub ? `${categoryAtToken(sub)} ${name}` : null,
    name,
  ].filter(Boolean)
  await page.keyboard.press('Escape')
  let row = null
  let usedQuery = ''
  for (const query of queries) {
    row = await findItemRow(name, query)
    if (row) {
      usedQuery = query
      break
    }
  }
  if (!row) throw new Error(`Could not find table row for ${name} (tried ${queries.join(', ')})`)
  console.log('opened', name, 'via', usedQuery)
  await row.click()
  await page.waitForTimeout(1200)
  const tip = page.getByRole('tooltip').filter({ hasText: name })
  await tip.first().waitFor({ timeout: 60000 })
  const soldBy = tip.getByText(/sold by/i)
  if ((await soldBy.count()) > 0) {
    await soldBy.first().scrollIntoViewIfNeeded()
  } else {
    await tip.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await page.waitForTimeout(400)
  }
  await page.waitForTimeout(500)
}

async function captureCraftingVendorAccordions() {
  await page.getByRole('button', { name: 'Back to catalog' }).click({ timeout: 5000 }).catch(() => {})
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(1200)
  const detail = page.locator('.craft-detail')
  await detail.waitFor({ timeout: 60000 })
  const listRow = page.locator('.craft-list button').nth(1)
  await listRow.click()
  await page.waitForTimeout(800)
  let accordions = page.locator('.craft-vendor-prices')
  if ((await accordions.count()) === 0) {
    for (let i = 2; i < 25; i += 1) {
      await page.locator('.craft-list button').nth(i).click()
      await page.waitForTimeout(400)
      accordions = page.locator('.craft-vendor-prices')
      if ((await accordions.count()) > 0) break
    }
  }
  if ((await accordions.count()) === 0) {
    throw new Error('No craft-vendor-prices accordions found in crafting helper')
  }
  const collapsedPath = `${outDir}/crafting-vendor-prices-collapsed.png`
  await detail.screenshot({ path: collapsedPath })
  const collapsedSize = (await stat(collapsedPath)).size
  if (collapsedSize < 10_000) {
    throw new Error(`Crafting collapsed screenshot too small (${collapsedSize})`)
  }
  console.log('screenshot crafting collapsed', collapsedSize, 'bytes', 'accordions', await accordions.count())
  const first = accordions.first()
  await first.scrollIntoViewIfNeeded()
  await first.evaluate((el) => {
    el.open = true
  })
  await page.waitForTimeout(500)
  const expandedPath = `${outDir}/crafting-vendor-prices-expanded.png`
  await detail.screenshot({ path: expandedPath })
  const expandedSize = (await stat(expandedPath)).size
  if (expandedSize < 8_000) {
    throw new Error(`Crafting expanded screenshot too small (${expandedSize})`)
  }
  const open = await first.evaluate((el) => el.open)
  if (!open) throw new Error('Vendor prices accordion did not open')
  console.log('screenshot crafting expanded', expandedSize, 'bytes')
}

async function captureTextSelectionHighlight() {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.getByRole('button', { name: 'Back to catalog' }).click({ timeout: 5000 }).catch(() => {})
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(1000)
  await page.locator('.craft-list button').nth(1).click()
  await page.waitForTimeout(500)
  const target = page.locator('.craft-detail h3').first()
  await target.waitFor({ timeout: 60000 })
  await target.scrollIntoViewIfNeeded()
  const selectionText = await target.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
    return sel?.toString() ?? ''
  })
  await page.waitForTimeout(400)
  if (selectionText.trim().length < 2) {
    throw new Error(`Text selection empty (${JSON.stringify(selectionText)})`)
  }
  const path = `${outDir}/text-selection-highlight.png`
  await page.screenshot({ path, fullPage: false })
  const size = (await stat(path)).size
  if (size < 20_000) throw new Error(`Selection screenshot too small (${size})`)
  console.log('screenshot text selection', selectionText.trim(), size, 'bytes')
}

async function captureCraftingLayoutWide() {
  await ready()
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(1000)
  const path = `${outDir}/crafting-layout-wide.png`
  await page.screenshot({ path, fullPage: false })
  console.log('screenshot crafting wide', (await stat(path)).size)
}

async function captureCraftingLayoutNarrow() {
  await page.setViewportSize({ width: 1000, height: 600 })
  await page.waitForTimeout(600)
  const path = `${outDir}/crafting-layout-narrow.png`
  await page.screenshot({ path, fullPage: false })
  console.log('screenshot crafting narrow', (await stat(path)).size)
  await page.locator('.craft-list').evaluate((el) => {
    el.scrollTop = el.scrollHeight / 3
  })
  await page.locator('.craft-detail').evaluate((el) => {
    el.scrollTop = 120
  })
  await page.waitForTimeout(400)
  const scrolled = `${outDir}/crafting-layout-narrow-scrolled.png`
  await page.screenshot({ path: scrolled, fullPage: false })
  console.log('screenshot crafting narrow scrolled', (await stat(scrolled)).size)
}

async function capturePriceRulesSpacing() {
  await ready()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(800)
  const rules = page.locator('.craft-price-rules')
  await rules.evaluate((el) => {
    el.open = true
  })
  await page.waitForTimeout(400)
  const path = `${outDir}/price-rules-inline-coins.png`
  await rules.screenshot({ path })
  console.log('screenshot price rules', (await stat(path)).size)
}

async function captureCoinTooltip() {
  await ready()
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(800)
  const rules = page.locator('.craft-price-rules')
  await rules.evaluate((el) => {
    el.open = true
  })
  const coin = page.locator('.craft-price-rules .price-coin-tip').first()
  await coin.waitFor({ timeout: 30000 })
  await coin.hover()
  await page.waitForTimeout(500)
  const tip = page.locator('.info-tip-layer', { hasText: /coin/i })
  await tip.first().waitFor({ timeout: 10000 })
  const path = `${outDir}/coin-tooltip-hover.png`
  await page.screenshot({ path, fullPage: false })
  console.log('screenshot coin tooltip', (await stat(path)).size)
}

async function captureIconLoadingPlaceholder() {
  const slow = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1280, height: 800 },
  })
  const slowPage = await slow.newPage()
  const client = await slowPage.context().newCDPSession(slowPage)
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: (80 * 1024) / 8,
    uploadThroughput: (40 * 1024) / 8,
  })
  await slowPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await slowPage.waitForTimeout(300)
  const path = `${outDir}/icon-loading-placeholders.png`
  await slowPage.screenshot({ path, fullPage: false })
  const hasPlaceholder = await slowPage.locator('.icon-image.is-loading').count()
  console.log('screenshot icon loading', (await stat(path)).size, 'loading', hasPlaceholder)
  await slow.close()
}

for (const id of itemIds) {
  const item = catalog.getItemDetail(id)
  if (!item) throw new Error(`missing item ${id}`)
  const name = item.name
  await openItemByName(name, item)
  const path = `${outDir}/built-${id}.png`
  await page.getByRole('tooltip').first().screenshot({ path })
  const size = (await stat(path)).size
  const tipText = await page.getByRole('tooltip').first().innerText()
  if (!tipText.includes(name) || /failed to fetch/i.test(tipText)) {
    throw new Error(`Tooltip for ${id} invalid: ${tipText.slice(0, 120)}`)
  }
  if (!/sold by/i.test(tipText)) {
    const afterScroll = await page.getByRole('tooltip').first().innerText()
    if (!/sold by/i.test(afterScroll)) {
      throw new Error(`Sold By section not visible for ${id}`)
    }
  }
  if (size < 20_000) {
    throw new Error(`Screenshot too small for ${id} (${size} bytes)`)
  }
  console.log('screenshot', id, name, size, 'bytes')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}

async function captureMobileCatalog() {
  await ready()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload({ waitUntil: 'networkidle', timeout: 180000 })
  await page.waitForTimeout(1200)
  const closed = `${outDir}/mobile-catalog-390-closed.png`
  await page.screenshot({ path: closed, fullPage: false })
  console.log('screenshot mobile catalog closed', (await stat(closed)).size)
  await page.getByRole('button', { name: 'Search & filters' }).click()
  await page.waitForTimeout(600)
  const open = `${outDir}/mobile-catalog-390-filter-sheet.png`
  await page.screenshot({ path: open, fullPage: false })
  const sheet = page.locator('.side-sheet-panel')
  if ((await sheet.count()) === 0) throw new Error('Filter side sheet not open')
  console.log('screenshot mobile filter sheet', (await stat(open)).size)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}

async function captureMobileCrafting() {
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(1000)
  const path = `${outDir}/mobile-crafting-390.png`
  await page.screenshot({ path, fullPage: false })
  console.log('screenshot mobile crafting', (await stat(path)).size)
}

await captureCraftingLayoutWide()
await captureCraftingLayoutNarrow()
await captureCraftingVendorAccordions()
await capturePriceRulesSpacing()
await captureCoinTooltip()
await captureTextSelectionHighlight()
await captureIconLoadingPlaceholder()
await captureMobileCatalog()
await captureMobileCrafting()

await context.close()
await browser.close()