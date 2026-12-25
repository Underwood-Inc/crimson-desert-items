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

async function waitForDesktopFilters(page: Page) {
  await waitForCatalogShell(page)
  await page.locator('#catalog-search').waitFor({ timeout: 120_000 })
}

async function openSelectByLabel(page: Page, label: string) {
  const trigger = page.getByRole('button', { name: label, exact: true }).first()
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  await page.getByRole('listbox').last().waitFor({ state: 'visible', timeout: 15_000 })
}

async function assertListboxOptionsStyled(page: Page) {
  const metrics = await page.evaluate(() => {
    const listbox = [...document.querySelectorAll('[role="listbox"]')].at(-1)
    if (!listbox) return null
    const listRect = listbox.getBoundingClientRect()
    const options = [...listbox.querySelectorAll('[role="option"]')]
    return options.map((el) => {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      return {
        width: rect.width,
        listWidth: listRect.width,
        backgroundColor: style.backgroundColor,
      }
    })
  })
  expect(metrics).not.toBeNull()
  expect(metrics!.length).toBeGreaterThan(0)
  for (const row of metrics!) {
    expect(row.width).toBeGreaterThan(row.listWidth * 0.85)
    expect(row.backgroundColor).not.toBe('rgb(255, 255, 255)')
  }
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before dropdown styling e2e')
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

describe('dropdown option and empty-state styling', () => {
  test('metric, filter, and mobile dropdowns use full-width dark-themed rows', async () => {
    const browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage()

    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await waitForDesktopFilters(page)

    await openSelectByLabel(page, CATALOG_COPY.metric)
    await assertListboxOptionsStyled(page)
    await page.screenshot({
      path: path.join(artifactsDir, 'dropdown-metric-open-desktop.png'),
      fullPage: false,
    })

    await page.getByPlaceholder(CATALOG_COPY.searchMetrics).fill('zzzz-no-such-metric')
    await expect.poll(async () => page.getByRole('status').textContent()).toBe(
      CATALOG_COPY.selectNoMatches,
    )
    await page.screenshot({
      path: path.join(artifactsDir, 'dropdown-metric-empty-search-desktop.png'),
      fullPage: false,
    })

    await page.mouse.click(8, 8)

    await openSelectByLabel(page, CATALOG_COPY.category)
    await assertListboxOptionsStyled(page)
    await page.mouse.click(8, 8)

    await openSelectByLabel(page, CATALOG_COPY.rarity)
    await assertListboxOptionsStyled(page)
    await page.mouse.click(8, 8)

    await page.getByRole('button', { name: CATALOG_COPY.moreFilters }).click()
    await openSelectByLabel(page, CATALOG_COPY.subcategory)
    await assertListboxOptionsStyled(page)
    await page.screenshot({
      path: path.join(artifactsDir, 'dropdown-other-filters-desktop.png'),
      fullPage: false,
    })

    await page.setViewportSize({ width: 393, height: 852 })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await waitForCatalogShell(page)
    await page.getByRole('button', { name: CATALOG_COPY.searchAndFilters }).click()
    await page.locator('#catalog-search').waitFor({ timeout: 30_000 })
    await openSelectByLabel(page, CATALOG_COPY.metric)
    await assertListboxOptionsStyled(page)
    await page.screenshot({
      path: path.join(artifactsDir, 'dropdown-mobile-393.png'),
      fullPage: false,
    })

    await context.close()
    await browser.close()
  }, 300_000)
})