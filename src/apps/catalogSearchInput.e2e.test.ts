/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const artifactsDir = '/opt/cursor/artifacts'
const MOBILE_VIEWPORT = { width: 393, height: 852 } as const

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
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
  await page.waitForFunction(
    () => !document.body.innerText.includes('Opening SQLite database'),
    undefined,
    { timeout: 240_000 },
  )
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 120_000 })
  await page.locator('[class*="group-card"]').first().waitFor({ timeout: 120_000 })
}

async function openMobileSearch(page: Page) {
  await waitForCatalogShell(page)
  await page.getByRole('button', { name: CATALOG_COPY.searchAndFilters }).click()
  const search = page.locator('#catalog-search')
  await search.waitFor({ timeout: 30_000 })
  return search
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before catalog search e2e')
    }
  }
  const previewPort = await pickFreePort()
  baseUrl = `http://127.0.0.1:${previewPort}/`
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
  await waitForHttp(baseUrl)
}, 300_000)

afterAll(async () => {
  previewProc?.kill('SIGTERM')
})

describe('catalog search input mobile', () => {
  test('rapid type and backspace never rubber-bands in the mobile search panel', async () => {
    const browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: MOBILE_VIEWPORT,
    })
    const page = await context.newPage()
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })

    const search = await openMobileSearch(page)
    await search.click()
    await search.pressSequentially('shield', { delay: 35 })
    await expect.poll(() => search.inputValue()).toBe('shield')

    const valuesWhileDeleting: string[] = []
    for (let i = 0; i < 3; i++) {
      await search.press('Backspace')
      const value = await search.inputValue()
      valuesWhileDeleting.push(value)
      expect(value).not.toBe('shield')
    }
    expect(valuesWhileDeleting.at(-1)).toBe('shi')

    await expect.poll(() => search.inputValue(), { timeout: 5000 }).toBe('shi')

    await search.blur()
    await page.waitForTimeout(400)

    await expect.poll(() => search.inputValue(), { timeout: 10_000 }).toBe('shi')

    await expect
      .poll(
        async () => page.locator('[data-detail-trigger]').filter({ hasText: /shield/i }).count(),
        { timeout: 90_000 },
      )
      .toBeGreaterThan(0)

    await page.locator('button[class*="side-sheet-close"]').click()

    await page.screenshot({
      path: path.join(artifactsDir, 'catalog-search-mobile-backspace-393.png'),
      fullPage: false,
    })

    await context.close()
    await browser.close()
  }, 300_000)
})