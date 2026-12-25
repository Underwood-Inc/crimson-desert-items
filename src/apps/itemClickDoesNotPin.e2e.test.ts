/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  FLOATING_DETAIL_BODY_CLASS,
} from '../molecules/catalog/detailSurfaceClasses.ts'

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

function hoverTooltipLayers(page: Page) {
  return page
    .locator('[class*="tooltip-layer"]:not([class*="is-pinned"])')
    .filter({ has: page.locator(`article .${FLOATING_DETAIL_BODY_CLASS}`) })
}

function pinnedTooltipLayers(page: Page) {
  return page
    .locator('[class*="tooltip-layer"][class*="is-pinned"]')
    .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before item click e2e')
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

describe('catalog row click navigation (Playwright)', () => {
  test('plain click opens item details without pinning or stuck hover tooltips', async () => {
    const browser = await chromium.launch()
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage({ viewport: { width: 1400, height: 1000 } })

    await drillToItemRows(page)

    const row = page.locator('[data-detail-trigger]').first()
    await page.keyboard.down('Alt')
    await row.hover()
    await page.waitForTimeout(900)
    await hoverTooltipLayers(page).last().waitFor({ state: 'visible', timeout: 30_000 })
    await page
      .locator('[data-item-row]')
      .first()
      .getByRole('button', { name: 'Pin floating card' })
      .click()
    await page.keyboard.up('Alt')
    await page.waitForTimeout(700)
    await pinnedTooltipLayers(page).last().waitFor({ state: 'visible', timeout: 30_000 })
    expect(await pinnedTooltipLayers(page).count()).toBe(1)
    await page.screenshot({ path: path.join(artifactsDir, 'item-click-explicit-pin.png'), fullPage: true })
    await page.getByRole('button', { name: 'Unpin tooltip' }).first().click()
    await page.waitForTimeout(400)
    await row.hover()
    await page.waitForTimeout(900)

    const hoverTip = hoverTooltipLayers(page).last()
    await hoverTip.waitFor({ state: 'visible', timeout: 30_000 })
    await page.screenshot({ path: path.join(artifactsDir, 'item-click-hover-tooltip.png'), fullPage: true })

    const filterSearch = await page.locator('input[type="search"], input[placeholder*="Search"]').first().inputValue().catch(() => '')
    const scrollBefore = await page.evaluate(() => window.scrollY)

    await row.click()
    await page.waitForTimeout(600)

    await page.locator('[class*="item-details-page"]').first().waitFor({ state: 'visible', timeout: 30_000 })
    const hash = await page.evaluate(() => window.location.hash)
    expect(hash).toMatch(/^#item=.+/)

    expect(await pinnedTooltipLayers(page).count()).toBe(0)
    expect(await hoverTooltipLayers(page).count()).toBe(0)
    await page.screenshot({ path: path.join(artifactsDir, 'item-click-details-no-tooltips.png'), fullPage: true })

    await page.goBack()
    await page.waitForTimeout(800)
    await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 60_000 })
    const scrollAfter = await page.evaluate(() => window.scrollY)
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThan(80)
    const filterAfter = await page.locator('input[type="search"], input[placeholder*="Search"]').first().inputValue().catch(() => '')
    expect(filterAfter).toBe(filterSearch)

    await browser.close()
  }, 240_000)
})