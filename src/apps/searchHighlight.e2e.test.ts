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

async function waitForCatalogReady(page: Page) {
  await page.waitForFunction(
    () => !document.body.innerText.includes('Opening SQLite database'),
    undefined,
    { timeout: 240_000 },
  )
}

async function openCatalogItems(page: Page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  await page.waitForTimeout(1500)
  await waitForCatalogReady(page)
  const categoryButton = page.getByLabel('Category', { exact: true })
  await categoryButton.waitFor({ state: 'visible', timeout: 60_000 })
  await categoryButton.click()
  await page.getByRole('option', { name: /Weapons/i }).first().click()
  await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
}

async function commitSearch(page: Page, query: string) {
  const input = page.locator('#catalog-search')
  await input.waitFor({ state: 'visible', timeout: 30_000 })
  await input.fill(query)
  await page.waitForTimeout(query === '' ? 200 : 600)
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before search highlight e2e')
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
}, 240_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

describe('search match highlighting (Playwright)', () => {
  test(
    'highlights catalog table, tooltip, item details, and clears on empty search',
    async () => {
    const browser = await chromium.launch()
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()

    await openCatalogItems(page)
    await commitSearch(page, 'sword')

    const tableMarks = page.locator('[data-item-row] mark, [data-detail-trigger] mark')
    await tableMarks.first().waitFor({ state: 'visible', timeout: 30_000 })
    expect(await tableMarks.count()).toBeGreaterThan(0)

    const firstRow = page.locator('[data-detail-trigger]').filter({ hasText: /sword/i }).first()
    await firstRow.waitFor({ state: 'visible', timeout: 30_000 })
    await firstRow.focus()
    await page.locator('[role="tooltip"]').waitFor({ state: 'visible', timeout: 30_000 })
    const tooltipMarks = page.locator('[role="tooltip"] mark')
    await tooltipMarks.first().waitFor({ state: 'visible', timeout: 30_000 })
    expect(await tooltipMarks.count()).toBeGreaterThan(0)

    await page.screenshot({
      path: path.join(artifactsDir, 'search-highlight-catalog-tooltip-desktop-1280.png'),
      fullPage: true,
    })

    await firstRow.blur()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    await firstRow.click()
    await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 60_000 })
    const detailsMarks = page.locator('[data-item-details-body] mark')
    await detailsMarks.first().waitFor({ state: 'visible', timeout: 60_000 })
    expect(await detailsMarks.count()).toBeGreaterThan(0)

    await page.screenshot({
      path: path.join(artifactsDir, 'search-highlight-item-details-desktop-1280.png'),
      fullPage: true,
    })

    await page.getByRole('button', { name: 'Back to catalog' }).click()
    await openCatalogItems(page)
    await commitSearch(page, 'sword')
    await page.setViewportSize({ width: 393, height: 852 })
    await page.waitForTimeout(400)
    await page.locator('[data-detail-trigger] mark').first().waitFor({ state: 'visible', timeout: 30_000 })
    await page.screenshot({
      path: path.join(artifactsDir, 'search-highlight-catalog-mobile-393.png'),
      fullPage: true,
    })

    await page.setViewportSize({ width: 1280, height: 800 })
    await commitSearch(page, '')
    await pageWaitNoMarks(page)

    await browser.close()
    },
    600_000,
  )
})

async function pageWaitNoMarks(page: Page) {
  await page.waitForFunction(() => document.querySelectorAll('mark').length === 0, undefined, {
    timeout: 30_000,
  })
}