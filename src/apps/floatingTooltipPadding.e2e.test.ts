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

async function readBodyPadding(tip: Locator) {
  return tip.evaluate((layer, bodyClass) => {
    const body =
      layer.querySelector(`.${bodyClass}`) ?? layer.querySelector('[class*="tooltip-body"]')
    if (!body) return null
    const style = getComputedStyle(body)
    return {
      left: Number.parseFloat(style.paddingLeft),
      right: Number.parseFloat(style.paddingRight),
    }
  }, FLOATING_DETAIL_BODY_CLASS)
}

function assertPadding(pair: { left: number; right: number } | null, label: string) {
  expect(pair, label).not.toBeNull()
  expect(pair!.left, `${label} padding-left`).toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)
  expect(pair!.right, `${label} padding-right`).toBeGreaterThanOrEqual(FLOATING_DETAIL_INSET_PX)
}

beforeAll(async () => {
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before floating tooltip padding e2e')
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

describe('floating tooltip interior padding (Playwright)', () => {
  test('hover and pinned floating tooltips keep >=14px horizontal inset', async () => {
    const browser = await chromium.launch()
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage({ viewport: { width: 1400, height: 1000 } })

    await drillToItemRows(page)
    const row = page.locator('[data-detail-trigger]').first()
    await row.hover()
    await page.waitForTimeout(900)

    const hoverTip = visibleTooltipLayers(page).last()
    await hoverTip.waitFor({ state: 'visible', timeout: 30_000 })
    assertPadding(await readBodyPadding(hoverTip), 'desktop hover')

    await page
      .locator('[data-item-row]')
      .first()
      .getByRole('button', { name: 'Pin floating card' })
      .click()
    await page.waitForTimeout(700)
    const pinnedTip = visibleTooltipLayers(page)
      .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
      .last()
    await pinnedTip.waitFor({ state: 'visible', timeout: 30_000 })
    assertPadding(await readBodyPadding(pinnedTip), 'desktop pinned')

    await page.setViewportSize({ width: 393, height: 852 })
    await row.hover({ force: true })
    await page.waitForTimeout(900)
    const mobileHover = visibleTooltipLayers(page).last()
    assertPadding(await readBodyPadding(mobileHover), 'mobile hover')

    await pinnedTip.waitFor({ state: 'visible', timeout: 10_000 })
    assertPadding(await readBodyPadding(pinnedTip), 'mobile pinned')

    await browser.close()
  }, 180_000)
})