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
const BEAVER_ID = 'pet-beaver'
const COOT_ID = 'pet-coot'
const BOARHOUND_ID = 'pet-boarhound'
const BLACK_FOREST_RABBIT_ID = 'pet-black-forest-rabbit'
const COOT_FOOD_ENTRY_COUNT = 7
const ICON_SAMPLE_ITEMS = [
  { id: 'a-blaze-of-red-blossoms', slug: 'a-blaze-of-red-blossoms' },
  { id: 'a-certain-plan', slug: 'a-certain-plan' },
  { id: 'a-guards-memoir', slug: 'a-guards-memoir' },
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

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before pet food e2e')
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
}, 240_000)

afterAll(async () => {
  previewProc?.kill('SIGTERM')
})

async function openPet(page: import('playwright').Page, itemId: string) {
  await page.goto(`${baseUrl}#item=${encodeURIComponent(itemId)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  await page.waitForFunction(
    () => !document.body.innerText.includes('Opening SQLite database'),
    undefined,
    { timeout: 240_000 },
  )
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 120_000 })
}

describe('pet food trust points copy', () => {
  test('beaver and black forest rabbit food sections; catalog icon row', async () => {
    const browser = await chromium.launch()
    const viewports = [
      { name: 'desktop', width: 1280, height: 800 },
      { name: 'mobile', width: 393, height: 852 },
    ] as const
    try {
      for (const viewport of viewports) {
        const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
        await openPet(page, BEAVER_ID)
        const beaverBody = await page.locator('body').innerText()
        expect(beaverBody).toContain('Rough Tree Branch')
        expect(beaverBody).toContain('Rough and Sturdy Tree Branch')
        expect(beaverBody).toContain('Fruit')
        expect(beaverBody).not.toMatch(/Item #\d+/)
        const branchHits = beaverBody.match(/Rough Tree Branch/g) ?? []
        expect(branchHits.length).toBeLessThanOrEqual(2)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-beaver-food-trust-${viewport.name}.png`),
          fullPage: true,
        })

        await openPet(page, COOT_ID)
        const cootSection = page.getByRole('button', { name: /Food's Trust Points/i })
        await cootSection.waitFor({ timeout: 60_000 })
        const cootSectionLabel = await cootSection.innerText()
        expect(cootSectionLabel).toMatch(new RegExp(String(COOT_FOOD_ENTRY_COUNT)))
        const cootBody = await page.locator('body').innerText()
        expect(cootBody).toContain('Ricefish')
        expect(cootBody).toContain('Insect')
        expect(cootBody).toContain('Small Rasbora')
        expect(cootBody).not.toContain('Dragonfly')

        await openPet(page, BOARHOUND_ID)
        const boarhoundFood = page.getByRole('button', { name: /Food's Trust Points/i })
        await boarhoundFood.waitFor({ timeout: 60_000 })
        const boarhoundMainText = await page.locator('main').innerText()
        expect(boarhoundMainText).toContain('Meat')
        expect(boarhoundMainText).toContain('Bird Meat')
        expect(boarhoundMainText).toContain('Dairy Product')
        const plusTen = await page.locator('main').evaluate((root) => (root.textContent ?? '').split('+10').length - 1)
        expect(plusTen).toBeGreaterThanOrEqual(5)
        const foodSectionText = await boarhoundFood.locator('xpath=ancestor::section[1]').innerText()
        expect(foodSectionText).not.toMatch(/Lean Bird Meat\s*\+35/)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-boarhound-food-trust-${viewport.name}.png`),
          fullPage: true,
        })
        await cootSection.click()
        await page.waitForTimeout(400)
        const cootChips = page.locator('[class*="StatsBlock"] [class*="chip"], [data-chip]')
        const chipCount = await cootChips.count()
        if (chipCount > 0) {
          expect(chipCount).toBe(COOT_FOOD_ENTRY_COUNT)
        }
        await page.screenshot({
          path: path.join(artifactsDir, `pet-coot-food-trust-${viewport.name}.png`),
          fullPage: true,
        })

        await openPet(page, BLACK_FOREST_RABBIT_ID)
        const rabbitBody = await page.locator('body').innerText()
        expect(rabbitBody).toContain('Rough Tree Branch')
        expect(rabbitBody).toMatch(/\+35/)
        expect(rabbitBody).not.toMatch(/Item #\d+/)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-black-forest-rabbit-food-trust-${viewport.name}.png`),
          fullPage: true,
        })

        for (const sample of ICON_SAMPLE_ITEMS) {
          await page.goto(`${baseUrl}#item=${encodeURIComponent(sample.id)}`, {
            waitUntil: 'domcontentloaded',
            timeout: 120_000,
          })
          await page.waitForFunction(
            () => !document.body.innerText.includes('Opening SQLite database'),
            undefined,
            { timeout: 240_000 },
          )
          await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 120_000 })
          const icon = page.locator('main img[src*="icons/"]').first()
          await icon.waitFor({ timeout: 90_000 })
          const box = await icon.boundingBox()
          expect(box?.width, sample.id).toBeGreaterThan(0)
          await page.screenshot({
            path: path.join(artifactsDir, `catalog-icon-${sample.slug}-${viewport.name}.png`),
            fullPage: viewport.name === 'mobile',
          })
        }

        await page.close()
      }
    } finally {
      await browser.close()
    }
  }, 300_000)
})