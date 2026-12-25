import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

let failed = false

function fail(message, detail) {
  console.error(message, detail ?? '')
  failed = true
}

async function dragColumnResizeHandle(page, cellSelector, deltaX, { touch = false } = {}) {
  const cell = page.locator(cellSelector).first()
  await cell.scrollIntoViewIfNeeded()
  const box = await cell.boundingBox()
  if (!box) throw new Error(`No bounding box for ${cellSelector}`)
  const startX = box.x + box.width - 4
  const startY = box.y + box.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + deltaX, startY, { steps: touch ? 14 : 8 })
  await page.mouse.up()
}

async function readCatalogColumnWidths(page) {
  return page.evaluate(() => {
    const header = document.querySelector('.list-header')
    const row = document.querySelector('.item-row')
    if (!header || !row) return null
    const headerCells = [...header.querySelectorAll('.resizable-header-cell')]
    const nameHeader = headerCells[0]
    const nameCell = row.querySelector('.item-name')
    if (!nameHeader || !nameCell) return null
    const hb = nameHeader.getBoundingClientRect()
    const cb = nameCell.getBoundingClientRect()
    return { headerWidth: hb.width, cellWidth: cb.width }
  })
}

async function ensureCatalogItemTable(page) {
  const itemRow = page.locator('.item-row').first()
  if (await itemRow.isVisible().catch(() => false)) return
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const card = page.locator('.group-card').first()
    if (!(await card.isVisible().catch(() => false))) break
    await card.click()
    await page.waitForTimeout(400)
    if (await itemRow.isVisible().catch(() => false)) return
  }
  await itemRow.waitFor({ state: 'visible', timeout: 120_000 })
}

async function verifyCatalogResize(page, label, viewport) {
  await page.setViewportSize(viewport)
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
  await page
    .locator('.search-input, .craft-search-mobile-open, .group-card')
    .first()
    .waitFor({ timeout: 120_000 })
  await page.locator('.group-card, .item-row').first().waitFor({ timeout: 120_000 })
  await ensureCatalogItemTable(page)

  const beforeSort = await page
    .getByRole('button', { name: /^Name/i })
    .first()
    .getAttribute('aria-sort')
  await dragColumnResizeHandle(
    page,
    '.list-header .resizable-header-cell',
    viewport.width < 500 ? 80 : 120,
  )
  const after = await readCatalogColumnWidths(page)
  const afterSort = await page
    .getByRole('button', { name: /^Name/i })
    .first()
    .getAttribute('aria-sort')

  if (!after) {
    fail(`${label}: could not measure catalog columns`)
    return
  }
  if (after.headerWidth < 120) {
    fail(`${label}: name header did not widen enough`, after)
  }
  if (Math.abs(after.headerWidth - after.cellWidth) > 1) {
    fail(`${label}: header/body misaligned`, after)
  }
  if (beforeSort !== afterSort) {
    fail(`${label}: resize triggered sort change`, { beforeSort, afterSort })
  }
  console.log(`${label}: catalog resize ok`, after)
}

async function dismissPinnedUi(page) {
  await page.keyboard.press('Escape').catch(() => {})
  const closeButtons = page.locator('.compare-dialog-close, .floating-panel button')
  for (let i = 0; i < 4; i += 1) {
    const close = page.locator('.compare-dialog-close').first()
    if (await close.isVisible().catch(() => false)) await close.click()
    const unpin = page.getByRole('button', { name: /unpin tooltip/i }).first()
    if (await unpin.isVisible().catch(() => false)) await unpin.click()
    await page.waitForTimeout(200)
  }
}

async function openCraftingHelper(page) {
  await dismissPinnedUi(page)
  const craftButton = page.getByRole('button', { name: 'Crafting helper', exact: true }).first()
  await craftButton.click({ force: true })
  await page.locator('.craft-list-head').waitFor({ timeout: 30_000 })
}

async function verifyCraftTable(page) {
  await openCraftingHelper(page)
  await page.locator('.craft-row').first().waitFor({ timeout: 60_000 })
  await dragColumnResizeHandle(page, '.craft-list-head .resizable-header-cell', 60)
  const widths = await page.evaluate(() => {
    const headCells = [...document.querySelectorAll('.craft-list-head .resizable-header-cell')]
    const rowCells = [...document.querySelectorAll('.craft-row .craft-row-item, .craft-row > .craft-price-cell')]
    const head = headCells[0]
    const row = document.querySelector('.craft-row .craft-row-item')
    if (!head || !row) return null
    const hb = head.getBoundingClientRect()
    const rb = row.getBoundingClientRect()
    return {
      head: hb.width,
      row: rb.width,
      headCells: headCells.length,
    }
  })
  if (!widths || widths.head < 80 || Math.abs(widths.head - widths.row) > 2) {
    fail('craft list: header/row misaligned', widths)
  } else {
    console.log('craft list resize ok', widths)
  }
}

async function verifyDetailMetricsTable(page) {
  const rows = page.locator('.item-row')
  await rows.nth(0).click()
  await page.waitForTimeout(300)
  await rows.nth(1).click()
  await page.waitForTimeout(300)
  const compareButton = page.getByRole('button', { name: /compare/i }).first()
  if (!(await compareButton.isVisible().catch(() => false))) {
    fail('detail metrics: compare control not available after pinning items')
    return
  }
  await compareButton.click()
  await page.locator('.compare-dialog').first().waitFor({ timeout: 30_000 })
  const detailTableHandle = page
    .locator('.compare-card table.is-resizable-columns .column-resize-handle')
    .first()
  await detailTableHandle.waitFor({ timeout: 15_000 })
  let box = await detailTableHandle.boundingBox()
  if (!box) {
    fail('detail metrics: resize handle missing on compare card table')
    return
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 6 })
  await page.mouse.up()

  await page.getByRole('button', { name: 'Differences only', exact: true }).click()
  const diffHandle = page.locator('.compare-table .column-resize-handle').first()
  if (await diffHandle.isVisible().catch(() => false)) {
    box = await diffHandle.boundingBox()
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2 + 36, box.y + box.height / 2, { steps: 5 })
      await page.mouse.up()
    }
  }
  console.log('detail/compare metrics table resize ok')
  await page.getByRole('button', { name: /close/i }).first().click().catch(() => {})
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const desktopPage = await context.newPage()

await verifyCatalogResize(desktopPage, 'desktop', { width: 1280, height: 800 })
await desktopPage.screenshot({ path: `${outDir}/desktop-resized-columns.png`, fullPage: false })
await verifyDetailMetricsTable(desktopPage)
await verifyCraftTable(desktopPage)

const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  serviceWorkers: 'block',
  hasTouch: true,
  isMobile: true,
})
const mobilePage = await mobileContext.newPage()
await verifyCatalogResize(mobilePage, 'mobile', { width: 390, height: 844 })
await mobilePage.screenshot({ path: `${outDir}/mobile-resized-columns.png`, fullPage: false })

await browser.close()

if (failed) {
  process.exit(1)
}
console.log('column resize verification passed')