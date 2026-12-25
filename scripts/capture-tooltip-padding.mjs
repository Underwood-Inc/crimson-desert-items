import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const base =
  process.env.PREVIEW_URL ?? process.env.APP_URL ?? 'http://127.0.0.1:4173/'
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
  const closeSheet = page.locator('[class*="side-sheet-close"]')
  if ((await closeSheet.count()) > 0) {
    await closeSheet.click()
    await page.waitForTimeout(600)
  }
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

async function pinItemBySearch(page, query, title) {
  let searchInput = page.locator('#catalog-search, [class*="search-input"]').first()
  if (!(await searchInput.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Search & filters' }).click()
    await page.waitForTimeout(400)
    searchInput = page.locator('#catalog-search, [class*="search-input"]').first()
  }
  await searchInput.fill(query)
  await page.waitForTimeout(1800)
  const itemRow = page.locator('[class*="item-row"]').filter({ hasText: title }).first()
  await itemRow.waitFor({ state: 'visible', timeout: 60_000 })
  await itemRow.scrollIntoViewIfNeeded()
  await itemRow.click({ force: true })
  await page.waitForTimeout(1000)
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
}

async function scrollTooltipSections(page, tip) {
  const scroll = tip.locator('[class*="tooltip-scroll"]')
  await scroll.evaluate((element) => {
    element.scrollTop = 0
    const headings = [...element.querySelectorAll('h3')].map((node) => node.textContent?.trim())
    for (const title of ['Crafting Recipes', 'Sold By', 'Map Points']) {
      const heading = [...element.querySelectorAll('h3')].find(
        (node) => node.textContent?.trim() === title,
      )
      if (heading) {
        heading.scrollIntoView({ block: 'start' })
        break
      }
    }
    return headings
  })
  await page.waitForTimeout(500)
}

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch()
const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } })

// Pinned Ancient Shield tooltip (desktop)
await waitCatalog(desktop, { expectSearch: true })
await drillToItems(desktop)
const row = await openAncientShieldRow(desktop)
await row.scrollIntoViewIfNeeded()
await row.click({ force: true })
await desktop.waitForTimeout(1200)
await desktop.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
const pinnedTip = pinnedAncientShieldTooltip(desktop)
await pinnedTip.waitFor({ state: 'visible', timeout: 30_000 })
await scrollTooltipSections(desktop, pinnedTip)
await pinnedTip.screenshot({ path: `${outDir}/tooltip-padding-desktop-pinned-ancient-shield.png` })

// Hover tooltip (unpinned) on a catalog row
await desktop.keyboard.press('Escape').catch(() => {})
await desktop.reload({ waitUntil: 'domcontentloaded' })
await waitCatalog(desktop, { expectSearch: true })
await drillToItems(desktop)
const hoverRow = await openAncientShieldRow(desktop)
const hoverBox = await hoverRow.boundingBox()
if (hoverBox) {
  await desktop.mouse.move(hoverBox.x + hoverBox.width / 2, hoverBox.y + hoverBox.height / 2)
}
await desktop.waitForTimeout(1000)
const hoverTip = desktop
  .locator('[class*="tooltip-layer"]')
  .filter({ has: desktop.getByRole('heading', { name: ANCIENT_SHIELD, exact: true }) })
  .filter({ has: desktop.getByRole('button', { name: 'Pin tooltip' }) })
  .last()
await hoverTip.waitFor({ state: 'visible', timeout: 30_000 })
await hoverTip.screenshot({ path: `${outDir}/tooltip-padding-desktop-hover-ancient-shield.png` })

// @ search autocomplete
const search = desktop.locator('#catalog-search, [class*="search-input"]').first()
await search.fill('@fish')
await desktop.waitForTimeout(800)
const menu = desktop.locator('[class*="search-menu"]').first()
await menu.waitFor({ state: 'visible', timeout: 10_000 })
await menu.screenshot({ path: `${outDir}/tooltip-padding-search-at-menu.png` })

// Compare dialog + radar (i) tip — pin two shields
await pinItemBySearch(desktop, '"Ancient Shield"', ANCIENT_SHIELD)
await pinItemBySearch(desktop, '"Demeniss Royal Guard Shield"', 'Demeniss Royal Guard Shield')
await desktop.getByRole('button', { name: 'Compare' }).last().click({ force: true })
await desktop.getByText('Pinned comparison').waitFor({ timeout: 30_000 })
await desktop.waitForTimeout(800)
await desktop.getByRole('dialog', { name: 'Pinned comparison' }).screenshot({
  path: `${outDir}/tooltip-padding-compare-dialog.png`,
})
const radarInfo = desktop.locator('[class*="info-icon"]').first()
await radarInfo.hover()
await desktop.waitForTimeout(500)
const radarTip = desktop.locator('[class*="info-tip-layer"]').last()
await radarTip.waitFor({ state: 'visible', timeout: 10_000 })
await radarTip.screenshot({ path: `${outDir}/tooltip-padding-radar-info-tip.png` })
await desktop.getByRole('button', { name: 'Close comparison' }).click().catch(() => {})
await desktop.keyboard.press('Escape').catch(() => {})

// Crafting helper score InfoTip
try {
  await desktop.keyboard.press('Escape').catch(() => {})
  await desktop.getByRole('button', { name: 'Crafting helper', exact: true }).click()
  await desktop.locator('[class*="craft-list-head"]').waitFor({ timeout: 120_000 })
  const craftPick = desktop.locator('[class*="craft-name"]').first()
  if ((await craftPick.count()) > 0) {
    await craftPick.click({ force: true })
    await desktop.waitForTimeout(1200)
    const scoreTipAnchor = desktop.locator('[class*="craft-score-box"]').first()
    await scoreTipAnchor.waitFor({ state: 'visible', timeout: 15_000 })
    await scoreTipAnchor.hover()
    await desktop.waitForTimeout(500)
    await desktop.locator('[class*="info-tip-layer"]').last().screenshot({
      path: `${outDir}/tooltip-padding-crafting-score-tip.png`,
    })
  }
} catch (error) {
  console.warn('crafting score tip capture skipped:', error.message)
}

// Silver coin rich tooltip — pick first visible price coin in catalog
await desktop.keyboard.press('Escape').catch(() => {})
await desktop.reload({ waitUntil: 'domcontentloaded' })
await waitCatalog(desktop, { expectSearch: true })
await drillToItems(desktop)
const silverTrigger = desktop.locator('[class*="rich-tooltip-trigger"]').first()
if ((await silverTrigger.count()) > 0) {
  await silverTrigger.scrollIntoViewIfNeeded()
  await silverTrigger.hover()
  await desktop.waitForTimeout(900)
  const currencyTip = desktop.locator('[class*="tooltip-layer"]').last()
  await currencyTip.screenshot({ path: `${outDir}/tooltip-padding-currency-rich-tooltip.png` })
}

// Mobile pinned item tooltip (393×852)
const mobile = await browser.newPage({ viewport: { width: 393, height: 852 } })
await waitCatalog(mobile, { expectSearch: false })
await drillToItems(mobile)
const mRow = await openAncientShieldRow(mobile)
await mRow.scrollIntoViewIfNeeded()
await mRow.click({ force: true })
await mobile.waitForTimeout(1200)
const mobileTip = mobile
  .locator('[class*="tooltip-layer"]')
  .filter({ has: mobile.getByRole('heading', { name: ANCIENT_SHIELD, exact: true }) })
  .last()
await mobile.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
await mobileTip.waitFor({ state: 'visible', timeout: 30_000 })
await mobileTip.screenshot({ path: `${outDir}/tooltip-padding-mobile-item-detail.png` })

await browser.close()
console.log('saved tooltip padding screenshots to', outDir)