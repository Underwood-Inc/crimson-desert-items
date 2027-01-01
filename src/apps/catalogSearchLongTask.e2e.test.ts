/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const artifactsDir = '/opt/cursor/artifacts'

/** Tuned from branch `catalogPerfBenchmark.mjs` with modest headroom (see PR report). */
const PERF_THRESHOLDS = {
  'desktop-1280': { maxLongTaskMs: 200, maxFrameGapMs: 150 },
  'mobile-393': { maxLongTaskMs: 250, maxFrameGapMs: 200 },
} as const

const VIEWPORTS = [
  { width: 1280, height: 800, label: 'desktop-1280' as const },
  { width: 393, height: 852, label: 'mobile-393' as const },
]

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

interface TypingPerfStats {
  maxFrameGapMs: number
  maxLongTaskMs: number
}

async function measureSearchTyping(page: Page, query: string): Promise<TypingPerfStats> {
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
    ;(window as unknown as { __longTasks?: number[] }).__longTasks = []
    ;(window as unknown as { __framePump?: number }).__framePump = requestAnimationFrame(pump)
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          ;(window as unknown as { __longTasks?: number[] }).__longTasks!.push(entry.duration)
        }
      }).observe({ type: 'longtask', buffered: false })
    } catch {
      /* unsupported */
    }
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
    const longTasks = (window as unknown as { __longTasks?: number[] }).__longTasks ?? []
    return {
      maxFrameGapMs: gaps.length > 0 ? Math.max(...gaps) : 0,
      maxLongTaskMs: longTasks.length > 0 ? Math.max(...longTasks) : 0,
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

describe('catalog search main-thread budget (Playwright)', () => {
  for (const viewport of VIEWPORTS) {
    const limits = PERF_THRESHOLDS[viewport.label]
    test(`typing "s" stays within long-task budget (${viewport.label})`, async () => {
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

      const stats = await measureSearchTyping(page, 's')

      await page.screenshot({
        path: path.join(artifactsDir, `catalog-search-longtask-${viewport.label}.png`),
        fullPage: false,
      })

      expect(
        stats.maxLongTaskMs,
        `max long task ${stats.maxLongTaskMs}ms frame gap ${stats.maxFrameGapMs}ms`,
      ).toBeLessThanOrEqual(limits.maxLongTaskMs)
      expect(stats.maxFrameGapMs).toBeLessThanOrEqual(limits.maxFrameGapMs)

      await context.close()
      await browser.close()
    }, 300_000)
  }

  test('branch perf thresholds fail on recorded main baseline fixture', () => {
    const fixturePath = path.join(repoRoot, 'scripts/fixtures/catalog-perf-main-baseline.json')
    const baseline = JSON.parse(readFileSync(fixturePath, 'utf8')) as {
      'desktop-1280': { maxLongTaskMs: number }
      'mobile-393': { maxLongTaskMs: number }
    }
    expect(baseline['desktop-1280'].maxLongTaskMs).toBeGreaterThan(PERF_THRESHOLDS['desktop-1280'].maxLongTaskMs)
    expect(baseline['mobile-393'].maxLongTaskMs).toBeGreaterThan(PERF_THRESHOLDS['mobile-393'].maxLongTaskMs)
  })
})