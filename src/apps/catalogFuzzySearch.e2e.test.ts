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

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before fuzzy search e2e')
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

describe('catalog fuzzy search (Playwright)', () => {
  test('racoon shows Raccoon with highlight in the table', async () => {
    const browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 1280, height: 800 },
    })
    const page = await context.newPage()
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await waitForCatalogShell(page)

    const search = page.locator('#catalog-search')
    await search.waitFor({ state: 'visible', timeout: 30_000 })
    await search.fill('racoon')
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('[data-detail-trigger]')].some((node) =>
          node.textContent?.toLowerCase().includes('raccoon'),
        ),
      undefined,
      { timeout: 120_000 },
    )

    const raccoonRow = page.locator('[data-detail-trigger]').filter({ hasText: /Raccoon/i })
    await raccoonRow.first().waitFor({ state: 'visible', timeout: 30_000 })

    const marks = raccoonRow.first().locator('mark')
    await marks.first().waitFor({ state: 'visible', timeout: 30_000 })
    expect(await marks.first().innerText()).toMatch(/raccoon/i)

    await page.screenshot({
      path: path.join(artifactsDir, 'catalog-search-racoon-fuzzy.png'),
      fullPage: false,
    })

    await context.close()
    await browser.close()
  }, 300_000)
})