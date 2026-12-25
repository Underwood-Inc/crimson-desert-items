import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const base =
  process.env.PREVIEW_URL ?? process.env.APP_URL ?? 'http://127.0.0.1:5173/'
const outDir = '/opt/cursor/artifacts'
const ANCIENT_SHIELD = 'Ancient Shield'

async function waitCatalog(page, { expectSearch = false } = {}) {
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  if (expectSearch) {
    await page.locator('#catalog-search, [class*="search-input"]').first().waitFor({ timeout: 120_000 })
  }
  await page.waitForTimeout(2500)
}

async function drillToItems(page) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    if ((await page.locator('[data-detail-trigger]').count()) > 0) return
    const card = page.locator('button').filter({ hasText: /items$/i }).first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
}

async function applyAncientShieldSearch(page) {
  let search = page.locator('#catalog-search, [class*="search-input"]').first()
  if (!(await search.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Search & filters' }).click()
    await page.waitForTimeout(400)
    search = page.locator('#catalog-search, [class*="search-input"]').first()
  }
  await search.fill('')
  await page.waitForTimeout(300)
  await search.fill(`"${ANCIENT_SHIELD}"`)
  await page.waitForTimeout(2000)
}

async function openAncientShieldRow(page) {
  await applyAncientShieldSearch(page)
  for (let depth = 0; depth < 8; depth += 1) {
    const row = page.locator('[class*="item-row"]').filter({ hasText: ANCIENT_SHIELD }).first()
    if ((await row.count()) > 0) return row
    const card = page.locator('[class*="group-card"]').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
  throw new Error(`Could not find row for ${ANCIENT_SHIELD}`)
}

function pinnedAncientShieldTooltip(page) {
  return page
    .locator('[class*="tooltip-layer"]')
    .filter({ has: page.getByRole('heading', { name: ANCIENT_SHIELD, exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
    .last()
}

async function scrollCraftingIntoView(page, tip) {
  const scroll = tip.locator('[class*="tooltip-scroll"]')
  if ((await scroll.count()) === 0) return
  await scroll.evaluate((element) => {
    const heading = [...element.querySelectorAll('h3')].find(
      (node) => node.textContent?.trim() === 'Crafting Recipes',
    )
    heading?.scrollIntoView({ block: 'start' })
  })
  await page.waitForTimeout(400)
}

async function pinAncientShieldForCompare(page) {
  const row = await openAncientShieldRow(page)
  await row.scrollIntoViewIfNeeded()
  await row.click({ force: true })
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
  const tip = pinnedAncientShieldTooltip(page)
  await tip.waitFor({ state: 'visible', timeout: 30_000 })
  await tip.locator('[class*="recipe-ingredient-list"]').waitFor({ timeout: 20_000 })
  await scrollCraftingIntoView(page, tip)
}

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch()
const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } })

await waitCatalog(desktop, { expectSearch: true })
await desktop.locator('#catalog-search, [class*="search-input"]').first().fill('sword')
await desktop.waitForTimeout(2000)
await drillToItems(desktop)
await desktop.waitForTimeout(1000)
await desktop.screenshot({ path: `${outDir}/scss-desktop-catalog.png` })

await desktop.reload({ waitUntil: 'domcontentloaded' })
await waitCatalog(desktop, { expectSearch: true })
await pinAncientShieldForCompare(desktop)
await desktop.screenshot({ path: `${outDir}/scss-desktop-compare.png`, fullPage: false })

await desktop.keyboard.press('Escape').catch(() => {})
await desktop.reload({ waitUntil: 'domcontentloaded' })
await waitCatalog(desktop, { expectSearch: true })
await desktop.getByRole('button', { name: 'Crafting helper', exact: true }).click()
await desktop.locator('[class*="craft-list-head"]').waitFor({ timeout: 120_000 })
await desktop.waitForTimeout(1500)
await desktop.screenshot({ path: `${outDir}/scss-desktop-craft.png` })

const mobile = await browser.newPage({ viewport: { width: 393, height: 852 } })
await waitCatalog(mobile, { expectSearch: false })
await mobile.screenshot({ path: `${outDir}/scss-mobile-393.png` })

await browser.close()
console.log('saved scss visual screenshots')