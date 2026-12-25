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

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SORCERERS_STAFF = "Sorcerer's Staff"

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

async function drillToItemRows(page: Page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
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

async function searchSorcerersStaff(page: Page) {
  let search = page.locator('#catalog-search, [class*="search-input"]').first()
  if (!(await search.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Search & filters' }).click()
    await page.waitForTimeout(400)
    search = page.locator('#catalog-search, [class*="search-input"]').first()
  }
  await search.fill(`"${SORCERERS_STAFF}"`)
  await page.waitForTimeout(2500)
}

function scrollBodyLocator(tip: Locator): Locator {
  return tip.locator(`.${FLOATING_DETAIL_BODY_CLASS}`)
}

async function readScrollBodyMetrics(body: Locator) {
  return body.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      scrollTop: element.scrollTop,
      paddingLeft: Number.parseFloat(style.paddingLeft),
      paddingRight: Number.parseFloat(style.paddingRight),
      paddingBottom: Number.parseFloat(style.paddingBottom),
      overflowY: style.overflowY,
      scrollbarWidth: style.scrollbarWidth,
    }
  })
}

async function pinTooltipLayerForCapture(page: Page, tip: Locator) {
  await tip.evaluate((layer) => {
    layer.style.top = '40px'
    const left = Math.max(16, Math.min(320, Math.round((window.innerWidth - layer.offsetWidth) / 2)))
    layer.style.left = `${left}px`
  })
  await page.waitForTimeout(200)
}

async function screenshotBodyVerticalStrip(
  page: Page,
  body: Locator,
  options: { edge: 'right-rail' | 'interior' },
): Promise<Buffer> {
  const box = await body.boundingBox()
  expect(box).toBeTruthy()
  const x =
    options.edge === 'right-rail'
      ? Math.floor(box!.x + box!.width - 9)
      : Math.floor(box!.x + 18)
  return page.screenshot({
    type: 'png',
    clip: {
      x,
      y: Math.floor(box!.y + 28),
      width: 8,
      height: Math.max(48, Math.floor(box!.height - 56)),
    },
  })
}

/** Chromium must use ::-webkit-scrollbar; `scrollbar-width: thin` disables it. */
async function expectWebkitScrollbarRailVisible(page: Page, body: Locator) {
  const rail = await screenshotBodyVerticalStrip(page, body, { edge: 'right-rail' })
  const interior = await screenshotBodyVerticalStrip(page, body, { edge: 'interior' })
  expect(
    rail.equals(interior),
    'scrollbar track/thumb on the right rail should differ from interior content pixels',
  ).toBe(false)
}

beforeAll(async () => {
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before floating tooltip scrollbar e2e')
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

describe('floating tooltip scrollbar (Playwright)', () => {
  test('pinned Sorcerer\'s Staff tooltip scrolls with visible scrollbar styling and inset padding', async () => {
    const browser = await chromium.launch()
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage({ viewport: { width: 1280, height: 900 } })

    await drillToItemRows(page)
    await searchSorcerersStaff(page)

    const row = page.locator('[data-item-row]').filter({ hasText: SORCERERS_STAFF }).first()
    await row.waitFor({ state: 'visible', timeout: 60_000 })
    await row.locator('button[data-detail-trigger]').hover()
    await page.waitForTimeout(700)
    await page.getByRole('button', { name: 'Pin tooltip' }).last().click()
    await page.waitForTimeout(600)

    const pinnedTip = page
      .locator('[class*="tooltip-layer"]')
      .filter({ has: page.getByRole('heading', { name: SORCERERS_STAFF, exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
      .last()
    await pinnedTip.waitFor({ state: 'visible', timeout: 30_000 })
    await pinTooltipLayerForCapture(page, pinnedTip)

    const body = scrollBodyLocator(pinnedTip)
    await body.waitFor({ state: 'visible', timeout: 15_000 })

    await body.evaluate((element) => {
      element.scrollTop = 0
    })

    const initial = await readScrollBodyMetrics(body)
    expect(initial.scrollHeight, 'tooltip body should overflow vertically').toBeGreaterThan(initial.clientHeight)
    expect(initial.overflowY).toBe('auto')
    await expectWebkitScrollbarRailVisible(page, body)
    expect(initial.paddingLeft).toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)
    expect(initial.paddingRight).toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)
    expect(initial.paddingBottom).toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)

    await body.evaluate((element) => {
      const refinement = [...element.querySelectorAll('h3')].find(
        (heading) => heading.textContent?.trim().toUpperCase() === 'REFINEMENT',
      )
      const targetTop = refinement
        ? Math.max(0, (refinement as HTMLElement).offsetTop - 4)
        : Math.min(200, element.scrollHeight - element.clientHeight)
      element.scrollTop = targetTop
    })
    await page.waitForTimeout(400)
    const atRefinement = await readScrollBodyMetrics(body)
    expect(atRefinement.scrollTop).toBeGreaterThan(0)
    expect(atRefinement.scrollTop).toBeGreaterThanOrEqual(initial.scrollTop)

    await body.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await page.waitForTimeout(400)
    const atBottom = await readScrollBodyMetrics(body)
    expect(atBottom.scrollTop + atBottom.clientHeight).toBeGreaterThanOrEqual(atBottom.scrollHeight - 2)
    expect(atBottom.paddingBottom).toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)

    const bottomSectionTitles = await body.evaluate((element) =>
      [...element.querySelectorAll('h3')].map((heading) => heading.textContent?.trim() ?? ''),
    )
    const hasTailSection = bottomSectionTitles.some((title) =>
      /^(MAP POINTS|CRAFTING RECIPES|CRAFTING RECIPE|CRAFTING|SOLD BY)/i.test(title),
    )
    expect(hasTailSection, `expected tail section in ${bottomSectionTitles.join(', ')}`).toBe(true)

    await browser.close()
  }, 180_000)
})