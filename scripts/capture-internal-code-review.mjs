import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

const ITEMS = [
  { query: 'fortune-iii', title: 'Fortune III', file: 'fortune-iii-effects.png', scrollSection: 'Effects' },
  {
    query: 'blessing-of-nature-i',
    title: 'Blessing of Nature I',
    file: 'blessing-of-nature-i-effects.png',
    scrollSection: 'Effects',
  },
  {
    query: '@mounts golden shark',
    title: 'Golden Shark',
    file: 'golden-shark-mount-stats.png',
    scrollSection: 'Stats',
  },
  {
    query: '@pets sparrow',
    title: 'Sparrow',
    file: 'pet-acquisition-status.png',
    scrollSection: 'Acquisition status',
  },
  {
    query: 'blue-patterned-ceramic',
    title: 'Blue Patterned Ceramic',
    file: 'blue-patterned-ceramic-sold-by.png',
    scrollSection: 'Sold By',
  },
  {
    query: 'kinetic-boat',
    title: 'Kinetic Boat',
    file: 'kinetic-boat-sold-by.png',
    scrollSection: 'Sold By',
  },
]

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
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

async function dismissTooltips() {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const unpin = page.getByRole('button', { name: 'Unpin tooltip' }).last()
    if ((await unpin.count()) === 0) break
    await unpin.click({ force: true })
    await page.waitForTimeout(350)
  }
}

async function search(query) {
  await dismissTooltips()
  const searchInput = page.locator('.search-input').first()
  await searchInput.fill('')
  await page.waitForTimeout(250)
  await searchInput.fill(query)
  await page.waitForTimeout(3200)
  await expandSearchResults()
}

async function openExactItem(query, exactName) {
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
  const fallback = page
    .locator('.item-row')
    .filter({ hasText: new RegExp(`^${escapeRegExp(exactName)}$`, 'm') })
    .first()
  if ((await fallback.count()) === 0) throw new Error(`No row titled ${exactName}`)
  await fallback.scrollIntoViewIfNeeded()
  await fallback.hover({ force: true })
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: 'Pin tooltip' }).last().click({ force: true })
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
}

async function scrollPinned(item) {
  const tip = page
    .locator('.tooltip-layer')
    .filter({ has: page.getByRole('heading', { name: item.title, exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
    .last()
  await tip.waitFor({ state: 'visible', timeout: 30_000 })
  const scroll = tip.locator('.tooltip-scroll')
  if (item.scrollSection && (await scroll.count())) {
    await scroll.evaluate((element, sectionTitle) => {
      const heading = [...element.querySelectorAll('h3')].find((h) => h.textContent?.trim() === sectionTitle)
      heading?.scrollIntoView({ block: 'start' })
    }, item.scrollSection)
  }
  await page.waitForTimeout(400)
  return tip
}

await ready()
await page.setViewportSize({ width: 1280, height: 900 })

for (const item of ITEMS) {
  await openExactItem(item.query, item.title)
  await scrollPinned(item)
  const path = `${outDir}/${item.file}`
  await page.screenshot({ path, fullPage: true })
  console.log('wrote', path)
}

await dismissTooltips()
await search('@mounts')
const filterBar = page.locator('.filter-bar, .filters, .catalog-filters').first()
if ((await filterBar.count()) > 0) {
  await filterBar.scrollIntoViewIfNeeded()
}
const acquisitionOption = page.getByText('Specific source', { exact: true }).first()
await acquisitionOption.waitFor({ timeout: 30_000 })
await page.screenshot({ path: `${outDir}/acquisition-status-filter.png`, fullPage: false })
console.log('wrote', `${outDir}/acquisition-status-filter.png`)

await browser.close()