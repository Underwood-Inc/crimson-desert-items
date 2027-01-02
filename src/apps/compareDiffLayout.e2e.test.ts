/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const artifactsDir = '/opt/cursor/artifacts'

let previewProc: ChildProcess | undefined
let baseUrl = ''

async function pickFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('Could not resolve preview port'))
        return
      }
      const port = address.port
      server.close((error) => (error ? reject(error) : resolve(port)))
    })
    server.on('error', reject)
  })
}

async function waitForHttp(url: string, timeoutMs = 120_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

async function waitForCatalogReady(page: Page) {
  await page.waitForFunction(
    () => !document.body.innerText.includes('Opening SQLite database'),
    undefined,
    { timeout: 240_000 },
  )
}

async function catalogSearch(page: Page) {
  let search = page.locator('#catalog-search, [class*="search-input"]').first()
  const needsSheet =
    (await page.locator('#catalog-search').count()) === 0 &&
    (await page.getByRole('button', { name: CATALOG_COPY.searchAndFilters }).count()) > 0
  if (needsSheet || !(await search.isVisible().catch(() => false))) {
    const open = page.getByRole('button', { name: CATALOG_COPY.searchAndFilters })
    if ((await open.count()) > 0) {
      await open.click({ force: true })
      await page.waitForTimeout(450)
      search = page.locator('#catalog-search, [class*="search-input"]').first()
    }
  }
  await search.waitFor({ state: 'attached', timeout: 60_000 })
  return search
}

async function drillToItemTable(page: Page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  await waitForCatalogReady(page)
  await page.waitForTimeout(1200)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if ((await page.locator('[data-detail-trigger]').count()) > 0) return
    const card = page.locator('[class*="group-card"]').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(700)
  }
  await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
}

async function refillCatalogSearch(page: Page, query: string) {
  let search = page.locator('#catalog-search, [class*="search-input"]').first()
  if ((await search.count()) === 0) {
    const open = page.getByRole('button', { name: CATALOG_COPY.searchAndFilters })
    if ((await open.count()) > 0) {
      await open.click({ force: true })
      await page.waitForTimeout(450)
    }
  }
  search = page.locator('#catalog-search, [class*="search-input"]').first()
  await search.waitFor({ state: 'attached', timeout: 60_000 })
  await search.fill(query, { force: true })
}

async function pinItemBySearch(page: Page, query: string) {
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).click({ force: true }).catch(() => undefined)
  await page.waitForTimeout(200)
  await refillCatalogSearch(page, query)
  await page.waitForTimeout(2600)
  const closeSheet = page.locator('button[class*="side-sheet-close"]')
  if (await closeSheet.isVisible().catch(() => false)) {
    await closeSheet.click({ force: true })
    await page.waitForTimeout(350)
  }
  const row = page.locator('[data-item-row]').filter({ hasText: new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }).first()
  await row.waitFor({ state: 'visible', timeout: 60_000 })
  await row.scrollIntoViewIfNeeded()
  await row.locator('[data-detail-trigger]').hover({ force: true })
  await page.waitForTimeout(700)
  await row.getByRole('button', { name: CATALOG_COPY.pinItem }).click({ force: true })
  await page.waitForTimeout(600)
}

async function openCompareDiffTwoBoots(page: Page) {
  await drillToItemTable(page)
  await pinItemBySearch(page, 'Scorchflame Leather Boots')
  await pinItemBySearch(page, 'Blackwing Leather Boots')

  await page.getByRole('button', { name: CATALOG_COPY.compareTooltip }).first().click()
  const dialog = page.getByRole('dialog', { name: CATALOG_COPY.compareTitle })
  await dialog.waitFor({ state: 'visible', timeout: 30_000 })
  await page.getByRole('button', { name: CATALOG_COPY.compareDiff, exact: true }).click()
  await dialog.getByRole('heading', { name: CATALOG_COPY.compareDiff }).waitFor({ state: 'visible', timeout: 30_000 })
  await dialog.locator('[class*="compare-metrics-table"]').first().waitFor({ state: 'visible', timeout: 30_000 })
  await page.waitForTimeout(400)
}

interface DomRect {
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
}

function rectsOverlap(a: DomRect, b: DomRect, gap = 2): boolean {
  return !(
    a.right <= b.left + gap ||
    a.left >= b.right - gap ||
    a.bottom <= b.top + gap ||
    a.top >= b.bottom - gap
  )
}

async function assertCompareDiffLayout(page: Page, viewportLabel: string) {
  const metrics = await page.evaluate(() => {
    const board = document.querySelector('[class*="compare-metrics-board"]')
    const scroll = document.querySelector('[class*="compare-metrics-scroll"]')
    const table = document.querySelector('[class*="compare-metrics-table"]') as HTMLTableElement | null
    if (!board || !scroll || !table) return null

    const headerCells = [...table.querySelectorAll('thead th')].map((cell) => {
      const rect = cell.getBoundingClientRect()
      return {
        text: cell.textContent?.trim() ?? '',
        rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
      }
    })

    const metricLabels = [...table.querySelectorAll('tbody th')].map((cell) => {
      const rect = cell.getBoundingClientRect()
      const row = cell.closest('tr')
      const valueCell = row?.querySelector('td')
      const valueRect = valueCell?.getBoundingClientRect()
      return {
        label: cell.textContent?.trim() ?? '',
        labelRect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
        valueRect: valueRect
          ? { left: valueRect.left, right: valueRect.right, top: valueRect.top, bottom: valueRect.bottom, width: valueRect.width, height: valueRect.height }
          : null,
      }
    })

    const scrollRect = scroll.getBoundingClientRect()
    const tableRect = table.getBoundingClientRect()

    return {
      scrollWidth: scroll.clientWidth,
      tableWidth: tableRect.width,
      headerCells,
      metricLabels,
      tableScrollWidth: table.scrollWidth,
      tableClientWidth: table.clientWidth,
    }
  })

  expect(metrics, `${viewportLabel}: compare metrics board missing`).not.toBeNull()

  const headerItemCols = metrics!.headerCells.filter((cell) => cell.text && cell.text !== 'Metric' && cell.text !== 'Trait')
  for (let i = 0; i < headerItemCols.length - 1; i += 1) {
    const left = headerItemCols[i]!
    const right = headerItemCols[i + 1]!
    expect(
      rectsOverlap(left.rect, right.rect),
      `${viewportLabel}: header "${left.text}" overlaps "${right.text}"`,
    ).toBe(false)
  }

  for (const row of metrics!.metricLabels) {
    if (!row.valueRect || !row.label.includes('Resistance')) continue
    expect(
      rectsOverlap(row.labelRect, row.valueRect),
      `${viewportLabel}: label "${row.label}" overlaps its value cell`,
    ).toBe(false)
  }

  expect(
    metrics!.tableWidth,
    `${viewportLabel}: table should fill most of the metrics scroll area`,
  ).toBeGreaterThan(metrics!.scrollWidth * 0.72)

  expect(
    metrics!.tableClientWidth + 2,
    `${viewportLabel}: table should not clip horizontally inside its box`,
  ).toBeGreaterThanOrEqual(Math.min(metrics!.tableScrollWidth, metrics!.tableClientWidth))

  const mergedHeader = metrics!.headerCells.map((c) => c.text).join('')
  expect(mergedHeader, `${viewportLabel}: item headers should not concatenate`).not.toMatch(/Leather Boots.*Leather Boots/i)
  expect(mergedHeader).not.toMatch(/Scorchflame LeatherBlackwing/i)
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before compare diff layout e2e')
    }
  }
  const previewPort = await pickFreePort()
  baseUrl = `http://127.0.0.1:${previewPort}/`
  const externalPreview = process.env.PREVIEW_URL?.trim()
  if (externalPreview) {
    baseUrl = externalPreview.endsWith('/') ? externalPreview : `${externalPreview}/`
    await waitForHttp(baseUrl)
    return
  }

  previewProc = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort', '--bypass-lock'],
    { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  await waitForHttp(baseUrl)
}, 300_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

const desktopViewports = [
  { label: '1024x576', width: 1024, height: 576 },
  { label: '1280x800', width: 1280, height: 800 },
] as const


describe('pinned comparison diff layout (Playwright)', () => {
  for (const viewport of desktopViewports) {
    test(`two-item differences-only layout at ${viewport.label}`, async () => {
      const browser = await chromium.launch()
      const page = await browser.newPage({
        viewport: { width: viewport.width, height: viewport.height },
      })
      await openCompareDiffTwoBoots(page)
      await page.screenshot({
        path: path.join(artifactsDir, `compare-diff-after-${viewport.label}.png`),
        fullPage: false,
      })
      await assertCompareDiffLayout(page, viewport.label)
      await browser.close()
    }, 300_000)
  }

  test('two-item differences-only layout at 393x852 (narrow viewport after open)', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await openCompareDiffTwoBoots(page)
    await page.setViewportSize({ width: 393, height: 852 })
    await page.waitForTimeout(500)
    await page.screenshot({
      path: path.join(artifactsDir, 'compare-diff-after-393x852.png'),
      fullPage: false,
    })
    await assertCompareDiffLayout(page, '393x852')
    await browser.close()
  }, 300_000)

  test('column resize on diff table keeps width without snap-back', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await openCompareDiffTwoBoots(page)
    const resizeHandle = page
      .locator('[class*="compare-metrics-table"] [aria-label^="Resize"]')
      .first()
    await resizeHandle.scrollIntoViewIfNeeded()
    const readMetricColWidth = () =>
      page.evaluate(() => {
        const col = document.querySelector('[class*="compare-metrics-table"] colgroup col')
        return col?.getAttribute('style') ?? ''
      })
    const beforeCol = await readMetricColWidth()
    await resizeHandle.focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(200)
    const afterDragCol = await readMetricColWidth()
    expect(afterDragCol).not.toBe(beforeCol)
    await page.waitForTimeout(400)
    const afterSettleCol = await readMetricColWidth()
    expect(afterSettleCol).toBe(afterDragCol)
    await browser.close()
  }, 300_000)
})