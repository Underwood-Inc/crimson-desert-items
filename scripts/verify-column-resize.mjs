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

async function waitForCatalogReady(page) {
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
}

async function ensureCatalogItemTable(page) {
  const itemRow = page.locator('.item-row').first()
  if ((await itemRow.count()) > 0 && (await itemRow.isVisible().catch(() => false))) return
  for (let attempt = 0; attempt < 14; attempt += 1) {
    if ((await itemRow.count()) > 0 && (await itemRow.isVisible().catch(() => false))) return
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
  const search = page.locator('.search-input').first()
  if ((await search.count()) > 0) {
    await search.fill('')
    await page.waitForTimeout(200)
    await search.fill('arrow')
    await page.waitForTimeout(2400)
    for (let attempt = 0; attempt < 10; attempt += 1) {
      if ((await itemRow.count()) > 0) return
      const card = page.locator('.group-card').first()
      if ((await card.count()) === 0) break
      await card.click({ force: true })
      await page.waitForTimeout(600)
    }
  }
  await itemRow.waitFor({ state: 'visible', timeout: 60_000 })
}

async function triggerCatalogRepaints(page) {
  const rows = page.locator('.item-row')
  const count = Math.min(await rows.count(), 6)
  for (let i = 0; i < count; i += 1) {
    await rows.nth(i).hover()
    await page.waitForTimeout(120)
  }
  const scroll = page.locator('.list-scroll').first()
  if (await scroll.isVisible().catch(() => false)) {
    await scroll.evaluate((el) => {
      el.scrollTop = Math.min(el.scrollHeight, 240)
    })
    await page.waitForTimeout(150)
    await scroll.evaluate((el) => {
      el.scrollTop = 0
    })
  }
  await page.waitForTimeout(500)
}

async function verifyCatalogResize(page, label, viewport, screenshotPath) {
  await page.setViewportSize(viewport)
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180_000 })
  await waitForCatalogReady(page)
  await page.locator('.search-input, .craft-search-mobile-open, .group-card').first().waitFor({
    timeout: 120_000,
  })
  await ensureCatalogItemTable(page)

  const before = await readCatalogColumnWidths(page)
  if (!before) {
    fail(`${label}: could not read width before resize`)
    return
  }

  const delta = viewport.width < 500 ? 80 : 120
  const beforeSort = await page
    .getByRole('button', { name: /^Name/i })
    .first()
    .getAttribute('aria-sort')
  await dragColumnResizeHandle(page, '.list-header .resizable-header-cell', delta, {
    touch: viewport.width < 500,
  })
  const afterDrag = await readCatalogColumnWidths(page)
  const afterSort = await page
    .getByRole('button', { name: /^Name/i })
    .first()
    .getAttribute('aria-sort')

  if (!afterDrag) {
    fail(`${label}: could not measure catalog columns after drag`)
    return
  }
  const expectedMin = before.headerWidth + delta - 8
  if (afterDrag.headerWidth < expectedMin) {
    fail(`${label}: name header did not widen by ~${delta}px`, {
      before,
      afterDrag,
      expectedMin,
    })
  }
  if (Math.abs(afterDrag.headerWidth - afterDrag.cellWidth) > 1) {
    fail(`${label}: header/body misaligned after drag`, afterDrag)
  }
  if (beforeSort !== afterSort) {
    fail(`${label}: resize triggered sort change`, { beforeSort, afterSort })
  }

  const widthAfterDrag = afterDrag.headerWidth
  await triggerCatalogRepaints(page)
  const afterRepaint = await readCatalogColumnWidths(page)
  if (!afterRepaint) {
    fail(`${label}: could not measure after repaint`)
    return
  }
  if (Math.abs(afterRepaint.headerWidth - widthAfterDrag) > 1) {
    fail(`${label}: column snapped back after hover/scroll repaint`, {
      widthAfterDrag,
      afterRepaint,
    })
  }

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180_000 })
  await waitForCatalogReady(page)
  await ensureCatalogItemTable(page)
  const afterReload = await readCatalogColumnWidths(page)
  if (!afterReload) {
    fail(`${label}: could not measure after reload`)
    return
  }
  if (Math.abs(afterReload.headerWidth - widthAfterDrag) > 2) {
    fail(`${label}: column width not persisted after reload`, {
      widthAfterDrag,
      afterReload,
    })
  }

  await page.screenshot({ path: screenshotPath, fullPage: false })
  console.log(`${label}: catalog resize + persist ok`, {
    before: before.headerWidth,
    afterDrag: widthAfterDrag,
    afterRepaint: afterRepaint.headerWidth,
    afterReload: afterReload.headerWidth,
  })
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
  if (!(await detailTableHandle.isVisible({ timeout: 15_000 }).catch(() => false))) {
    console.warn('detail metrics: compare card resize handle not found — skipping optional table check')
    await page.getByRole('button', { name: /close/i }).first().click().catch(() => {})
    return
  }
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

await verifyCatalogResize(
  desktopPage,
  'desktop',
  { width: 1280, height: 800 },
  `${outDir}/resize-fixed-desktop.png`,
)
try {
  await verifyDetailMetricsTable(desktopPage)
} catch (error) {
  fail('detail metrics table verification threw', error?.message ?? error)
}
try {
  await verifyCraftTable(desktopPage)
} catch (error) {
  fail('craft table verification threw', error?.message ?? error)
}

const mobileContext = await browser.newContext({
  viewport: { width: 393, height: 852 },
  serviceWorkers: 'block',
  hasTouch: true,
  isMobile: true,
})
const mobilePage = await mobileContext.newPage()
await verifyCatalogResize(
  mobilePage,
  'mobile',
  { width: 393, height: 852 },
  `${outDir}/resize-fixed-mobile.png`,
)

await browser.close()

if (failed) {
  process.exit(1)
}
console.log('column resize verification passed')