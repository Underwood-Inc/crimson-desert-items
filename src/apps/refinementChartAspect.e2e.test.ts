/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Locator, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  FLOATING_DETAIL_BODY_CLASS,
  FLOATING_DETAIL_INSET_PX,
} from '../molecules/catalog/detailSurfaceClasses.ts'
import {
  EMBEDDED_DETAIL_MAX_WIDTH_SINGLE_COL_PX,
  EMBEDDED_DETAIL_MAX_WIDTH_TWO_COL_PX,
} from '../molecules/catalog/embeddedDetailColumns.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const MARKER_RATIO_MIN = 0.9
const MARKER_RATIO_MAX = 1.1
const SORCERERS_STAFF_ID = 'sorcerers-staff'
const SIMPLE_ITEM_ID = 'iron-ore'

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

async function openItemDetails(page: Page, itemId: string) {
  await page.goto(`${baseUrl.replace(/\/$/, '/')}#item=${encodeURIComponent(itemId)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  await waitForCatalogReady(page)
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 120_000 })
}

async function openSorcerersStaffDetails(page: Page) {
  await openItemDetails(page, SORCERERS_STAFF_ID)
  await page.locator('[data-refinement-chart-marker]').first().waitFor({ timeout: 90_000 })
}

async function assertRoundChartMarkers(scope: Locator, label: string) {
  const markers = scope.locator('[data-refinement-chart-marker]')
  const count = await markers.count()
  expect(count, `${label}: marker count`).toBeGreaterThan(0)
  for (let index = 0; index < count; index += 1) {
    const box = await markers.nth(index).boundingBox()
    expect(box, `${label}: marker ${index} box`).not.toBeNull()
    const ratio = box!.width / box!.height
    expect(ratio, `${label}: marker ${index} width/height`).toBeGreaterThanOrEqual(MARKER_RATIO_MIN)
    expect(ratio, `${label}: marker ${index} width/height`).toBeLessThanOrEqual(MARKER_RATIO_MAX)
  }
}

async function assertItemDetailsBodyWidth(
  page: Page,
  viewportWidth: number,
  maxWidthPx: number,
  label: string,
) {
  const body = page.locator('[data-item-details-body]')
  await body.waitFor({ state: 'visible', timeout: 30_000 })
  const box = await body.boundingBox()
  expect(box, `${label}: details body box`).not.toBeNull()
  expect(box!.width, `${label}: details body width`).toBeLessThanOrEqual(maxWidthPx + 4)
  expect(box!.width, `${label}: details body not full bleed`).toBeLessThan(viewportWidth - 80)
}

async function assertEmbeddedTwoColumns(page: Page, label: string) {
  const layout = page.locator('[data-embedded-layout="two"]')
  await layout.waitFor({ state: 'visible', timeout: 30_000 })
  const left = page.locator('[data-embedded-detail-column="left"]')
  const right = page.locator('[data-embedded-detail-column="right"]')
  const leftBox = await left.boundingBox()
  const rightBox = await right.boundingBox()
  expect(leftBox, `${label}: left column box`).not.toBeNull()
  expect(rightBox, `${label}: right column box`).not.toBeNull()
  expect(leftBox!.x + leftBox!.width, `${label}: columns side-by-side`).toBeLessThanOrEqual(rightBox!.x + 2)
  expect(leftBox!.width, `${label}: left column width`).toBeGreaterThan(180)
  expect(leftBox!.width, `${label}: left column width`).toBeLessThan(620)
  expect(rightBox!.width, `${label}: right column width`).toBeGreaterThan(180)
  expect(rightBox!.width, `${label}: right column width`).toBeLessThan(620)
}

async function drillToItemRows(page: Page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await waitForCatalogReady(page)
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 120_000 })
  await page.waitForTimeout(2000)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if ((await page.locator('[data-detail-trigger]').count()) > 0) return
    const card = page.locator('[class*="group-card"]').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(800)
  }
  await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
}

function visibleTooltipLayers(page: Page): Locator {
  return page.locator('[class*="tooltip-layer"]').filter({ has: page.locator(`article .${FLOATING_DETAIL_BODY_CLASS}`) })
}

beforeAll(async () => {
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before refinement chart aspect e2e')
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
    [
      'exec',
      'vite',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(previewPort),
      '--strictPort',
      '--bypass-lock',
    ],
    { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const previewLog: string[] = []
  previewProc.stderr?.on('data', (chunk: Buffer) => previewLog.push(chunk.toString()))
  previewProc.stdout?.on('data', (chunk: Buffer) => previewLog.push(chunk.toString()))
  try {
    await waitForHttp(baseUrl)
  } catch (error) {
    previewProc.kill('SIGTERM')
    throw new Error(`${error}\npreview log:\n${previewLog.join('').slice(-2000)}`)
  }
}, 240_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

describe('refinement sparkline markers and embedded details layout (Playwright)', () => {
  test('two-column desktop, single-column mobile, simple-item fallback, floating tooltip unchanged', async () => {
    const browser = await chromium.launch()
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage({ viewport: { width: 1280, height: 800 } })

    await openSorcerersStaffDetails(page)
    await assertRoundChartMarkers(page.locator('main'), 'desktop embedded details')
    await assertEmbeddedTwoColumns(page, 'sorcerer staff desktop')
    await assertItemDetailsBodyWidth(
      page,
      1280,
      EMBEDDED_DETAIL_MAX_WIDTH_TWO_COL_PX,
      'two-column desktop',
    )

    await page.setViewportSize({ width: 393, height: 852 })
    await page.waitForTimeout(500)
    await assertRoundChartMarkers(page.locator('main'), 'mobile embedded details')
    expect(await page.locator('[data-embedded-detail-column="right"]').count()).toBe(0)
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= 393 + 2)
    expect(mobileOverflow, 'no horizontal overflow at 393px').toBe(true)

    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: 'Back to catalog' }).click()
    await openItemDetails(page, SIMPLE_ITEM_ID)
    await page.locator('[data-embedded-layout="single"]').waitFor({ timeout: 30_000 })
    expect(await page.locator('[data-embedded-detail-column="right"]').count()).toBe(0)
    await assertItemDetailsBodyWidth(
      page,
      1280,
      EMBEDDED_DETAIL_MAX_WIDTH_SINGLE_COL_PX,
      'simple item single column',
    )

    await page.getByRole('button', { name: 'Back to catalog' }).click()
    await drillToItemRows(page)
    await page.getByRole('textbox', { name: /search/i }).first().fill(`"Sorcerer's Staff"`)
    await page.waitForTimeout(2500)
    const row = page.locator('[data-item-row]').first()
    await row.waitFor({ state: 'visible', timeout: 120_000 })
    await row.locator('button[data-detail-trigger]').hover()
    await page.waitForTimeout(900)
    const hoverTip = visibleTooltipLayers(page).last()
    await hoverTip.waitFor({ state: 'visible', timeout: 30_000 })
    expect(await hoverTip.locator('[data-embedded-detail-column="left"]').count()).toBe(0)
    await assertRoundChartMarkers(hoverTip, 'desktop floating hover')

    const padding = await hoverTip.evaluate((layer, bodyClass) => {
      const body =
        layer.querySelector(`.${bodyClass}`) ?? layer.querySelector('[class*="tooltip-body"]')
      if (!body) return null
      const style = getComputedStyle(body)
      return {
        left: Number.parseFloat(style.paddingLeft),
        right: Number.parseFloat(style.paddingRight),
      }
    }, FLOATING_DETAIL_BODY_CLASS)
    expect(padding?.left, 'tooltip padding-left').toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)
    expect(padding?.right, 'tooltip padding-right').toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)

    await browser.close()
  }, 240_000)
})