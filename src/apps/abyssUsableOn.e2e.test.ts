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

async function pickFilterOption(page: Page, label: string, option: RegExp) {
  const control = page.getByLabel(label, { exact: true })
  await control.click()
  await page.getByRole('option', { name: option }).first().click()
  await page.waitForTimeout(900)
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before abyss usable_on e2e')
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
}, 180_000)

afterAll(async () => {
  previewProc?.kill('SIGTERM')
})

describe('abyss usable_on e2e', () => {
  test(
    'desktop Abyss Gear filtered by Ranged Weapons shows filter and table',
    async () => {
      const browser = await chromium.launch()
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
      try {
        await openCatalog(page)
        await clickGroupCard(page, /Abyss Gear/i)
        await clickGroupCard(page, /No slot/i)
        await pickFilterOption(page, 'Usable on', /Ranged Weapons/i)
        await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
        const footer = await page.locator('div[class*="list-footer"]').first().innerText()
        expect(footer).toMatch(/Showing 7 of/)
        const category = page.getByLabel('Category', { exact: true })
        expect(await category.innerText()).toMatch(/Abyss Gear/i)
        await page.screenshot({
          path: path.join(artifactsDir, 'abyss-usable-on-filter-ranged-weapons-desktop.png'),
          fullPage: true,
        })
      } finally {
        await browser.close()
      }
    },
    180_000,
  )

  test(
    'desktop item details for Aegis I shows multiple equipment types',
    async () => {
      const browser = await chromium.launch()
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
      try {
        await page.goto(`${baseUrl}#item=aegis-i`, {
          waitUntil: 'domcontentloaded',
          timeout: 120_000,
        })
        await page.getByRole('heading', { name: 'Aegis I' }).waitFor({ timeout: 90_000 })
        await page.getByText('Usable on: Armor, Shields').waitFor({ state: 'visible', timeout: 90_000 })
        await page.screenshot({
          path: path.join(artifactsDir, 'abyss-usable-on-item-details-aegis-i-desktop.png'),
          fullPage: true,
        })
      } finally {
        await browser.close()
      }
    },
    120_000,
  )

  test(
    'mobile Abyss Gear layout is readable without horizontal overflow',
    async () => {
      const browser = await chromium.launch()
      const page = await browser.newPage({ viewport: { width: 393, height: 852 } })
      try {
        await openCatalog(page)
        await clickGroupCard(page, /Abyss Gear/i)
        await clickGroupCard(page, /No slot/i)
        await page.locator('[data-detail-trigger]').first().waitFor({ state: 'visible', timeout: 90_000 })
        const overflow = await page.evaluate(() => {
          const root = document.documentElement
          return root.scrollWidth > root.clientWidth + 2
        })
        expect(overflow).toBe(false)
        const abyssbaneRow = page.locator('[data-detail-trigger]').filter({ hasText: 'Abyssbane I' }).first()
        await abyssbaneRow.waitFor({ state: 'visible', timeout: 60_000 })
        const abyssbaneText = await abyssbaneRow.innerText()
        expect(abyssbaneText).toContain('Footwear')
        expect(abyssbaneText).toContain('Gloves')
        expect(abyssbaneText).toContain('Weapons')
        expect(abyssbaneText.split('\n').filter((line) => line.trim() === 'Quest')).toHaveLength(0)
        await page.screenshot({
          path: path.join(artifactsDir, 'abyss-usable-on-mobile-abyss-gear.png'),
          fullPage: true,
        })
        await page.setViewportSize({ width: 360, height: 800 })
        await page.waitForTimeout(400)
        const overflow360 = await page.evaluate(() => {
          const root = document.documentElement
          return root.scrollWidth > root.clientWidth + 2
        })
        expect(overflow360).toBe(false)
        await page.screenshot({
          path: path.join(artifactsDir, 'abyss-usable-on-mobile-abyss-gear-360.png'),
          fullPage: true,
        })
      } finally {
        await browser.close()
      }
    },
    180_000,
  )
})