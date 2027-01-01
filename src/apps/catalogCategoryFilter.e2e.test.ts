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

async function openCatalog(page: Page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  await page.waitForTimeout(1500)
}

async function clickGroupCard(page: Page, label: string | RegExp) {
  const card = page.locator('[class*="group-card"]').filter({ hasText: label })
  await card.first().waitFor({ state: 'visible', timeout: 60_000 })
  await card.first().click({ force: true })
  await page.waitForTimeout(900)
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before category e2e')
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
}, 120_000)

afterAll(async () => {
  previewProc?.kill('SIGTERM')
})

async function footerCount(page: Page): Promise<string> {
  return page.locator('div[class*="list-footer"]').first().innerText()
}

describe('category filter e2e', () => {
  test(
    'Abyss Gear → No slot syncs dropdown and filters table',
    async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  try {
    await openCatalog(page)
    await clickGroupCard(page, /Abyss Gear/i)
    await clickGroupCard(page, /No slot/i)
    await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })

    const categorySelect = page.getByLabel('Category', { exact: true })
    expect(await categorySelect.innerText()).toMatch(/Abyss Gear/i)
    const footer = await footerCount(page)
    expect(footer).toMatch(/Showing 209 of/)

    const rows = page.locator('[data-detail-trigger]')
    const count = await rows.count()
    expect(count).toBeGreaterThan(0)
    for (let i = 0; i < Math.min(count, 12); i += 1) {
      const text = await rows.nth(i).innerText()
      expect(text.toLowerCase()).not.toMatch(/armadillo|arrow|miscellaneo/)
    }

    await page.screenshot({ path: path.join(artifactsDir, 'category-abyss-gear-no-slot.png'), fullPage: true })
  } finally {
    await browser.close()
  }
  },
    120_000,
  )

  test(
    'Weapons category from dropdown shows weapons only',
    async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  try {
    await openCatalog(page)
    const categoryButton = page.getByLabel('Category', { exact: true })
    await categoryButton.click()
    await page.getByRole('option', { name: /Weapons/i }).first().click()
    await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
    await page
      .waitForFunction(
        () =>
          document.querySelector('[class*="list-footer"]')?.textContent?.match(/Showing (533|532|531)/) != null,
        undefined,
        { timeout: 30_000 },
      )
    const footer = await footerCount(page)
    expect(footer).toMatch(/533|532|531/)
    await page.screenshot({ path: path.join(artifactsDir, 'category-dropdown-weapons.png'), fullPage: true })
  } finally {
    await browser.close()
  }
  },
    120_000,
  )
})