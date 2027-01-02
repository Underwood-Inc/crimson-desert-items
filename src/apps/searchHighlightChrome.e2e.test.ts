/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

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

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed')
  }
  const port = await pickFreePort()
  baseUrl = `http://127.0.0.1:${port}/`
  previewProc = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { cwd: repoRoot, stdio: 'pipe' },
  )
  await waitForHttp(baseUrl)
}, 240_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

describe('search highlight chrome (Playwright)', () => {
  test('does not highlight filter dropdowns or All categories drill chip when searching s', async () => {
    const browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 393, height: 852 },
    })
    const page = await context.newPage()
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180_000 })
    await page.waitForFunction(() => !document.body.innerText.includes('Opening SQLite database'), undefined, {
      timeout: 240_000,
    })
    await page.getByRole('button', { name: /search/i }).click()
    const search = page.locator('#catalog-search')
    await search.fill('s')
    await page.waitForTimeout(600)

    const categoryTrigger = page.getByLabel('Category', { exact: true })
    expect(await categoryTrigger.locator('mark').count()).toBe(0)

    await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
    const tableMarks = await page.locator('[data-detail-trigger] mark').count()
    expect(tableMarks).toBeGreaterThan(0)

    await page.screenshot({
      path: path.join(artifactsDir, 'search-highlight-no-chrome-mobile-393.png'),
      fullPage: false,
    })

    await browser.close()
  }, 300_000)
})