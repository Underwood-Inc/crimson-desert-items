/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { assertHeaderWrapsOnWordBoundaries } from '../molecules/ui/headerLabelWordWrap.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const artifactsDir = '/opt/cursor/artifacts'

const ITEM_SETS = {
  2: ['Scorchflame Leather Boots', 'Blackwing Leather Boots'],
  3: ['Scorchflame Leather Boots', 'Blackwing Leather Boots', 'Ferman Leather Boots'],
  4: [
    'Scorchflame Leather Boots',
    'Blackwing Leather Boots',
    'Ferman Leather Boots',
    'Grey Wolf Leather Boots',
  ],
} as const

const VIEWPORTS = [
  { label: '360x800', width: 360, height: 800 },
  { label: '393x852', width: 393, height: 852 },
  { label: '412x915', width: 412, height: 915 },
  { label: '1024x576', width: 1024, height: 576 },
  { label: '1280x800', width: 1280, height: 800 },
  { label: '1920x1080', width: 1920, height: 1080 },
] as const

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

function distAllowsFourPins(): boolean {
  const distDir = path.join(repoRoot, 'dist/assets')
  if (!existsSync(distDir)) return false
  const bundle = readdirSync(distDir).find((name) => name.startsWith('index-') && name.endsWith('.js'))
  if (!bundle) return false
  return readFileSync(path.join(distDir, bundle), 'utf8').includes('maxPins:4')
}

async function openCatalog(page: Page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await waitForCatalogReady(page)
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  await page.waitForTimeout(1500)
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function pinFromHoverTooltip(page: Page, itemName: string) {
  const trigger = page
    .locator('[data-detail-trigger]')
    .filter({ hasText: new RegExp(escapeRegExp(itemName), 'i') })
    .first()
  await trigger.waitFor({ state: 'visible', timeout: 60_000 })
  await trigger.scrollIntoViewIfNeeded()
  await trigger.hover({ force: true })
  await page.waitForTimeout(800)
  const hoverLayer = page.locator('[class*="tooltip-layer"]:not([class*="is-pinned"])').last()
  await hoverLayer.waitFor({ state: 'visible', timeout: 15_000 })
  await hoverLayer.getByRole('button', { name: CATALOG_COPY.pinTooltip }).click({ force: true })
  await page.waitForTimeout(700)
}

async function pinItemFromSearch(page: Page, itemName: string) {
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).click({ force: true }).catch(() => undefined)
  await refillCatalogSearch(page, itemName)
  await page.waitForTimeout(2600)
  const closeSheet = page.locator('button[class*="side-sheet-close"]')
  if (await closeSheet.isVisible().catch(() => false)) {
    await closeSheet.click({ force: true })
    await page.waitForTimeout(350)
  }
  await pinFromHoverTooltip(page, itemName)
}

async function openCompareDiff(page: Page, items: readonly string[], viewport: { width: number; height: number }) {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openCatalog(page)
  let expectedPins = 0
  for (const itemName of items) {
    await pinItemFromSearch(page, itemName)
    expectedPins += 1
    await page.waitForTimeout(400)
    expect(await page.locator('[class*="tooltip-layer"][class*="is-pinned"]').count()).toBe(expectedPins)
  }
  const compareBtn = page
    .locator('[class*="tooltip-layer"][class*="is-pinned"]')
    .first()
    .getByRole('button', { name: CATALOG_COPY.compareTooltip })
  await compareBtn.waitFor({ state: 'visible', timeout: 15_000 })
  await compareBtn.evaluate((button) => button.click())
  const dialog = page.getByRole('dialog', { name: CATALOG_COPY.compareTitle })
  await dialog.waitFor({ state: 'visible', timeout: 30_000 })
  const diffMode = dialog.getByRole('button', { name: CATALOG_COPY.compareDiff, exact: true })
  await diffMode.waitFor({ state: 'visible', timeout: 15_000 })
  await diffMode.evaluate((button) => button.click())
  await dialog.locator('table').first().waitFor({ state: 'visible', timeout: 30_000 })
  if (viewport.width !== 1280 || viewport.height !== 800) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.waitForTimeout(viewport.width < 900 ? 1_200 : 450)
  } else {
    await page.waitForTimeout(450)
  }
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

const SCORCHFLAME_BOOTS = 'Scorchflame Leather Boots'

async function assertCompareDiffLayout(
  page: Page,
  label: string,
  itemCount: number,
  viewportWidth: number,
) {
  const data = await page.evaluate(() => {
    const dialog = document.querySelector('[role=dialog][aria-label="Pinned comparison"]')
    const table = dialog?.querySelector('[class*="compare-metrics-table"]') as HTMLTableElement | null
    const scroll = dialog?.querySelector('[data-table-scrollport]') as HTMLElement | null
    const svg = dialog?.querySelector('svg')
    const content = dialog?.querySelector('[class*="compare-dialog-body"]') as HTMLElement | null
    const contentRect = content?.getBoundingClientRect()
    if (!table) return null

    function linesForLabelElement(labelEl: HTMLElement): string[] {
      const textNode = labelEl.firstChild
      if (!textNode || textNode.nodeType !== Node.TEXT_NODE) {
        return [labelEl.textContent?.trim() ?? '']
      }
      const full = labelEl.textContent ?? ''
      if (!full) return []
      const range = document.createRange()
      const lineTops: number[] = []
      const lines: string[] = []
      let currentTop: number | null = null
      let start = 0
      for (let index = 0; index < full.length; index += 1) {
        range.setStart(textNode, index)
        range.setEnd(textNode, index + 1)
        const top = Math.round(range.getBoundingClientRect().top)
        if (currentTop == null) {
          currentTop = top
          start = index
          continue
        }
        if (top !== currentTop) {
          lineTops.push(currentTop)
          lines.push(full.slice(start, index))
          currentTop = top
          start = index
        }
      }
      if (start < full.length) {
        lines.push(full.slice(start))
      }
      return lines
    }

    const headerCells = [...table.querySelectorAll('thead th')].map((cell) => {
      const el = cell as HTMLElement
      const labelEl =
        (cell.querySelector('[class*="resizable-header-label"]') as HTMLElement | null) ?? el
      const rect = cell.getBoundingClientRect()
      return {
        text: labelEl.textContent?.trim() ?? '',
        visualLines: linesForLabelElement(labelEl),
        scrollWidth: labelEl.scrollWidth,
        clientWidth: labelEl.clientWidth,
        rect: {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        },
      }
    })

    const firstRow = table.querySelector('tbody tr')
    const bodyRects: Array<DomRect | null> = []
    if (firstRow) {
      const rowTh = firstRow.querySelector('th')
      if (rowTh) bodyRects.push(rowTh.getBoundingClientRect())
      for (const td of [...firstRow.querySelectorAll('td')]) {
        bodyRects.push(td.getBoundingClientRect())
      }
    }

    const attackRow = [...table.querySelectorAll('tbody tr')].find((row) =>
      row.textContent?.match(/\bAttack\b/),
    )
    let labelValueGap: number | null = null
    if (attackRow) {
      const metricTh = attackRow.querySelector('th')
      const firstVal = attackRow.querySelector('td')
      if (metricTh && firstVal) {
        labelValueGap = firstVal.getBoundingClientRect().left - metricTh.getBoundingClientRect().right
      }
    }

    const radarLabels: Array<{ text: string; rect: DomRect }> = []
    if (svg) {
      const svgRect = svg.getBoundingClientRect()
      for (const textEl of [...svg.querySelectorAll('text')]) {
        const rect = textEl.getBoundingClientRect()
        radarLabels.push({
          text: textEl.textContent?.trim() ?? '',
          rect: {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
          },
        })
      }
      const tableRect = table.getBoundingClientRect()
      return {
        headerCells,
        bodyRects,
        labelValueGap,
        tableWidth: tableRect.width,
        tableLeft: tableRect.left,
        contentLeft: contentRect?.left ?? 0,
        contentWidth: contentRect?.width ?? 0,
        scrollPortWidth: scroll?.clientWidth ?? 0,
        scrollWidth: scroll?.clientWidth ?? 0,
        radarLabels,
        svgRect: {
          left: svgRect.left,
          right: svgRect.right,
          top: svgRect.top,
          bottom: svgRect.bottom,
          width: svgRect.width,
          height: svgRect.height,
        },
      }
    }

    const tableRect = table.getBoundingClientRect()
    return {
      headerCells,
      bodyRects,
      labelValueGap,
      tableWidth: tableRect.width,
      tableLeft: tableRect.left,
      contentLeft: contentRect?.left ?? 0,
      contentWidth: contentRect?.width ?? 0,
      scrollWidth: scroll?.clientWidth ?? 0,
      radarLabels,
      svgRect: null,
    }
  })

  expect(data, `${label}: missing compare table`).not.toBeNull()

  expect(data!.headerCells.length, `${label}: column header count`).toBe(itemCount + 1)

  const tops = data!.headerCells.map((cell) => cell.rect.top)
  expect(Math.max(...tops) - Math.min(...tops), `${label}: header cells must share one row`).toBeLessThan(5)

  for (let index = 0; index < data!.headerCells.length; index += 1) {
    const header = data!.headerCells[index]!
    const body = data!.bodyRects[index]
    expect(body, `${label}: missing body cell under header ${header.text}`).not.toBeNull()
    expect(Math.abs(header.rect.left - body!.left), `${label}: header "${header.text}" not over column`).toBeLessThan(
      6,
    )
    expect(
      Math.abs(header.rect.width - body!.width),
      `${label}: header "${header.text}" width mismatch`,
    ).toBeLessThan(12)
  }

  const itemHeaders = data!.headerCells.filter((cell) => cell.text && cell.text !== 'Metric' && cell.text !== 'Trait')
  for (let i = 0; i < itemHeaders.length - 1; i += 1) {
    expect(
      rectsOverlap(itemHeaders[i]!.rect, itemHeaders[i + 1]!.rect),
      `${label}: headers overlap`,
    ).toBe(false)
  }

  const mergedHeader = data!.headerCells.map((c) => c.text).join('')
  expect(mergedHeader).not.toMatch(/Scorchflame LeatherBlackwing/i)

  if (data!.svgRect) {
    const pad = 2
    const box = data!.svgRect
    for (const entry of data!.radarLabels) {
      expect(
        entry.rect.left,
        `${label}: radar label "${entry.text}" clipped left`,
      ).toBeGreaterThanOrEqual(box.left - pad)
      expect(
        entry.rect.right,
        `${label}: radar label "${entry.text}" clipped right`,
      ).toBeLessThanOrEqual(box.right + pad)
      expect(
        entry.rect.top,
        `${label}: radar label "${entry.text}" clipped top`,
      ).toBeGreaterThanOrEqual(box.top - pad)
      expect(
        entry.rect.bottom,
        `${label}: radar label "${entry.text}" clipped bottom`,
      ).toBeLessThanOrEqual(box.bottom + pad)
    }
    const lightning = data!.radarLabels.find((entry) => entry.text.includes('Lightning'))
    expect(lightning?.text, `${label}: lightning axis label visible`).toMatch(/Lightning/)
    expect(lightning?.text, `${label}: lightning label not clipped`).not.toMatch(/^htning/)
  }

  if (itemCount === 2 && viewportWidth >= 1024 && data!.labelValueGap != null) {
    expect(data!.labelValueGap, `${label}: Attack label→value gap too wide`).toBeLessThan(28)
    expect(data!.labelValueGap, `${label}: Attack label→value gap negative`).toBeGreaterThanOrEqual(-2)
  }

  if (itemCount === 2 && viewportWidth >= 1024) {
    expect(data!.tableWidth, `${label}: table should use most of scroll area`).toBeGreaterThan(
      data!.scrollWidth * 0.65,
    )
  }

  const phoneLayout = viewportWidth < 900
  if (phoneLayout && data!.contentWidth > 0) {
    expect(
      Math.abs(data!.tableLeft - data!.contentLeft),
      `${label}: diff table should align with dialog content left (stacked)`,
    ).toBeLessThan(24)
    const layoutWidth = Math.max(data!.scrollPortWidth, data!.tableWidth)
    const minWidthRatio = itemCount === 2 ? 0.9 : 0.8
    expect(
      layoutWidth,
      `${label}: diff table scrollport should span most of dialog content width`,
    ).toBeGreaterThan(data!.contentWidth * minWidthRatio)
  }

  for (const header of data!.headerCells) {
    expect(
      header.scrollWidth,
      `${label}: header "${header.text}" should not clip horizontally`,
    ).toBeLessThanOrEqual(header.clientWidth + 2)
    if (header.text === 'Metric' || header.text === 'Trait') {
      expect(header.text.length, `${label}: metric header truncated`).toBeGreaterThan(3)
    }
    if (header.text.includes('Leather Boots')) {
      expect(header.text, `${label}: item header truncated`).toMatch(/Leather Boots/)
    }
  }

  if (itemCount === 2 && (viewportWidth === 360 || viewportWidth === 393)) {
    const scorch = data!.headerCells.find((cell) => cell.text === SCORCHFLAME_BOOTS)
    expect(scorch, `${label}: expected Scorchflame header`).toBeTruthy()
    expect(scorch!.visualLines.join('|'), `${label}: Scorchflame header line boxes`).not.toMatch(
      /Scorchfla\|me/i,
    )
    assertHeaderWrapsOnWordBoundaries(scorch!.visualLines, SCORCHFLAME_BOOTS)
    expect(scorch!.text, `${label}: Scorchflame must not split mid-word in DOM`).not.toMatch(/Scorchfla[^m]/)
  }
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html')) || !distAllowsFourPins()) {
    const build = spawnSync('pnpm', ['build'], {
      cwd: repoRoot,
      stdio: 'inherit',
      env: { ...process.env, VITE_COMPARE_E2E_MAX_PINS: '4' },
    })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before compare diff layout e2e')
    }
  }
  const previewPort = await pickFreePort()
  baseUrl = `http://127.0.0.1:${previewPort}/`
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

describe('pinned comparison diff layout (Playwright)', { concurrent: false }, () => {
  for (const itemCount of [2, 3, 4] as const) {
    for (const viewport of VIEWPORTS) {
      test(`${itemCount} items differences-only at ${viewport.label}`, async () => {
        const browser = await chromium.launch()
        const page = await browser.newPage({
          viewport: { width: viewport.width, height: viewport.height },
        })
        await openCompareDiff(page, ITEM_SETS[itemCount], viewport)
        await assertCompareDiffLayout(page, `${itemCount}@${viewport.label}`, itemCount, viewport.width)
        if (itemCount === 2 && ['360x800', '393x852'].includes(viewport.label)) {
          await page.locator('[role=dialog]').screenshot({
            path: path.join(artifactsDir, `compare-header-wrap-after-${viewport.label}.png`),
          })
        }
        await browser.close()
      }, 300_000)
    }
  }

  test('column resize on diff table keeps width without snap-back', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await openCompareDiff(page, ITEM_SETS[2], { width: 1280, height: 800 })
    const resizeHandle = page.getByRole('dialog', { name: CATALOG_COPY.compareTitle }).locator('[aria-label^="Resize"]').first()
    await resizeHandle.scrollIntoViewIfNeeded()
    const readMetricColWidth = () =>
      page.evaluate(() => {
        const col = document
          .querySelector('[role=dialog][aria-label="Pinned comparison"] table')
          ?.querySelector('colgroup col')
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
    expect(await readMetricColWidth()).toBe(afterDragCol)
    await browser.close()
  }, 300_000)
})