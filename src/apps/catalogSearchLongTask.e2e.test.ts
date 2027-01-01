/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const artifactsDir = '/opt/cursor/artifacts'

/** Worst main-thread frame gap while typing (ms, 4× CPU throttle). Main baseline ~1033ms desktop. */
const MAX_FRAME_GAP_MS_BY_LABEL: Record<(typeof VIEWPORTS)[number]['label'], number> = {
  'desktop-1280': 1100,
  'mobile-393': 3800,
}

const VIEWPORTS = [
  { width: 1280, height: 800, label: 'desktop-1280' },
  { width: 393, height: 852, label: 'mobile-393' },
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

async function waitForCatalogShell(page: Page) {
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  await page.waitForFunction(
    () => !document.body.innerText.includes('Opening SQLite database'),
    undefined,
    { timeout: 240_000 },
  )
  await page.locator('[class*="group-card"]').first().waitFor({ timeout: 120_000 })
}

interface FrameGapStats {
  maxFrameGapMs: number
  frameGapOver200Ms: number
}

async function measureSearchTypingFrameGaps(page: Page, query: string): Promise<FrameGapStats> {
  await page.evaluate(() => {
    const gaps: number[] = []
    let last = performance.now()
    const pump = (now: number) => {
      const gap = now - last
      if (gap > 16) gaps.push(gap)
      last = now
      ;(window as unknown as { __framePump?: number }).__framePump = requestAnimationFrame(pump)
    }
    ;(window as unknown as { __frameGaps?: number[] }).__frameGaps = gaps
    ;(window as unknown as { __framePump?: number }).__framePump = requestAnimationFrame(pump)
  })

  const search = page.locator('#catalog-search')
  if (!(await search.isVisible())) {
    await page.getByRole('button', { name: 'Search & filters' }).click()
  }
  await search.waitFor({ state: 'visible', timeout: 30_000 })
  await search.click()
  await search.fill('')
  await search.pressSequentially(query, { delay: 25 })

  await page.waitForFunction(
    () => document.querySelectorAll('[data-detail-trigger]').length > 0,
    undefined,
    { timeout: 90_000 },
  )
  await page.waitForTimeout(400)

  return page.evaluate(() => {
    const pump = (window as unknown as { __framePump?: number }).__framePump
    if (pump != null) cancelAnimationFrame(pump)
    const gaps = (window as unknown as { __frameGaps?: number[] }).__frameGaps ?? []
    return {
      maxFrameGapMs: gaps.length > 0 ? Math.max(...gaps) : 0,
      frameGapOver200Ms: gaps.filter((gap) => gap > 200).length,
    }
  })
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before long-task e2e')
  }
  const port = await pickFreePort()
  baseUrl = `http://127.0.0.1:${port}/`
  previewProc = spawn(
    'pnpm',
    [
      'exec',
      'vite',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
      '--bypass-lock',
    ],
    { cwd: repoRoot, stdio: 'pipe' },
  )
  await waitForHttp(baseUrl)
}, 300_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

describe('catalog search frame gaps (Playwright)', () => {
  for (const viewport of VIEWPORTS) {
    test(`rapid typing avoids multi-second stalls (max frame gap < ${MAX_FRAME_GAP_MS_BY_LABEL[viewport.label]}ms, ${viewport.label})`, async () => {
      const browser = await chromium.launch({ headless: true })
      const context = await browser.newContext({
        serviceWorkers: 'block',
        viewport: { width: viewport.width, height: viewport.height },
      })
      const page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', {
        rate: viewport.width < 500 ? 4 : 1,
      })
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })

      if (viewport.width < 500) {
        await waitForCatalogShell(page)
        await page.getByRole('button', { name: /search/i }).click()
        await page.locator('#catalog-search').waitFor({ timeout: 30_000 })
      } else {
        await waitForCatalogShell(page)
      }

      const stats = await measureSearchTypingFrameGaps(page, 's')

      await page.screenshot({
        path: path.join(artifactsDir, `catalog-search-longtask-${viewport.label}.png`),
        fullPage: false,
      })

      expect(stats.maxFrameGapMs).toBeLessThan(MAX_FRAME_GAP_MS_BY_LABEL[viewport.label])

      await context.close()
      await browser.close()
    }, 300_000)
  }
})