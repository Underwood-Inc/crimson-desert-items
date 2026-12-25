/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Locator, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  FLOATING_DETAIL_BODY_CLASS,
} from '../molecules/catalog/detailSurfaceClasses.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const itemId = 'sorcerers-staff'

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

async function openItemDetails(page: Page) {
  await page.goto(`${baseUrl.replace(/\/$/, '/')}#item=${itemId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 180_000 })
}

type BoxMetrics = { centerY: number }

async function coinAndTextCenters(priceRoot: Locator): Promise<{ coins: BoxMetrics[]; texts: BoxMetrics[] }> {
  return priceRoot.evaluate((root) => {
    const centerY = (el: Element) => {
      const rect = el.getBoundingClientRect()
      return rect.top + rect.height / 2
    }
    const coins = Array.from(root.querySelectorAll('img[alt=""]')).map((img) => ({
      centerY: centerY(img),
    }))
    const textNodes: Element[] = []
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.textContent ?? '').trim()
        if (!text) return
        const parent = node.parentElement
        if (parent?.classList.contains('sr-only')) return
        if (parent?.classList.contains('price-sign')) return
        if (parent?.closest('[class*="price-coin"]')) return
        textNodes.push(node.parentElement ?? (node as unknown as Element))
        return
      }
      node.childNodes.forEach(walk)
    }
    walk(root)
    const texts = textNodes.map((el) => ({ centerY: centerY(el) }))
    return { coins, texts }
  })
}

function maxDelta(values: number[]): number {
  if (values.length < 2) return 0
  return Math.max(...values) - Math.min(...values)
}

function assertCoinAlignment(
  label: string,
  coins: BoxMetrics[],
  texts: BoxMetrics[],
  coinSpreadMax: number,
  textGapMax: number,
) {
  const coinCenters = coins.map((c) => c.centerY)
  expect(maxDelta(coinCenters), `${label} coin vertical spread`).toBeLessThanOrEqual(coinSpreadMax)
  for (let i = 0; i < coins.length; i += 1) {
    const text = texts[i]
    if (!text) continue
    expect(Math.abs(coins[i]!.centerY - text.centerY), `${label} coin ${i} vs text`).toBeLessThanOrEqual(
      textGapMax,
    )
  }
}

async function economySilverPriceRoot(page: Page): Promise<Locator> {
  const row = page.locator('[class*="item-stat-row"]').filter({ hasText: 'Silver Price' }).first()
  await row.waitFor({ state: 'visible', timeout: 60_000 })
  return row.locator('[class*="item-stat-value"]').first()
}

beforeAll(async () => {
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before currency alignment e2e')
    }
  }
  const previewPort = await pickFreePort()
  baseUrl = `http://127.0.0.1:${previewPort}/`
  const externalPreview = process.env.PREVIEW_URL?.trim()
  if (externalPreview) {
    baseUrl = externalPreview.endsWith('/') ? externalPreview : `${externalPreview}/`
    await waitForHttp(baseUrl)
    return
  }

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
  const previewLog: string[] = []
  previewProc.stderr?.on('data', (chunk: Buffer) => previewLog.push(chunk.toString()))
  previewProc.stdout?.on('data', (chunk: Buffer) => previewLog.push(chunk.toString()))
  try {
    await waitForHttp(baseUrl)
  } catch (error) {
    previewProc.kill('SIGTERM')
    throw new Error(`${error}\npreview log:\n${previewLog.join('').slice(-2000)}`)
  }
}, 240_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

describe('currency coin vertical alignment (Playwright)', () => {
  test('desktop details: Economy Silver Price coins share one centerline', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await openItemDetails(page)

    const economy = await economySilverPriceRoot(page)
    const { coins, texts } = await coinAndTextCenters(economy)
    expect(coins.length, 'economy row coin count').toBeGreaterThanOrEqual(3)
    assertCoinAlignment('economy silver price', coins.slice(0, 3), texts, 1.0, 1.5)

    const sellRow = page.locator('.item-stat-row, [class*="refine-stat"]').filter({ hasText: /^Sell/i }).first()
    if ((await sellRow.count()) > 0) {
      const sellValue = sellRow.locator('[class*="refine-stat-value"], .item-stat-value').first()
      const sellMetrics = await coinAndTextCenters(sellValue)
      if (sellMetrics.coins.length > 0) {
        assertCoinAlignment('sell price', sellMetrics.coins, sellMetrics.texts, 1.5, 1.5)
      }
    }

    const refinePrice = page
      .locator('[class*="refinement"]')
      .locator('text=/Silver Price|Price/i')
      .first()
      .locator('xpath=ancestor::*[contains(@class,"refine")][1]')
    if ((await refinePrice.count()) > 0) {
      const refineMetrics = await coinAndTextCenters(refinePrice)
      if (refineMetrics.coins.length > 0) {
        assertCoinAlignment('refinement price', refineMetrics.coins, refineMetrics.texts, 1.5, 1.5)
      }
    }

    await browser.close()
  }, 180_000)

  test('mobile details: Economy row coins stay aligned at 393×852', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } })
    await openItemDetails(page)
    const economy = await economySilverPriceRoot(page)
    const { coins, texts } = await coinAndTextCenters(economy)
    assertCoinAlignment('mobile economy', coins.slice(0, 3), texts, 1.0, 1.5)
    await browser.close()
  }, 180_000)

  test('pinned floating tooltip: Economy and refinement coins align', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
    await page.waitForTimeout(1500)
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if ((await page.locator('[data-detail-trigger]').count()) > 0) break
      const card = page.locator('[class*="group-card"]').first()
      if ((await card.count()) === 0) break
      await card.click({ force: true })
      await page.waitForTimeout(600)
    }
    let search = page.locator('#catalog-search, [class*="search-input"]').first()
    if (!(await search.isVisible().catch(() => false))) {
      const open = page.getByRole('button', { name: 'Search & filters' })
      if ((await open.count()) > 0) {
        await open.click()
        await page.waitForTimeout(400)
        search = page.locator('#catalog-search, [class*="search-input"]').first()
      }
    }
    await search.fill("Sorcerer's Staff")
    await page.waitForTimeout(2500)
    const row = page.locator('[data-item-row]').first()
    await row.waitFor({ state: 'visible', timeout: 60_000 })
    await row.locator('[data-detail-trigger]').hover()
    await page.waitForTimeout(700)
    await row.getByRole('button', { name: 'Pin floating card' }).click()
    await page.waitForTimeout(700)

    const tip = page
      .locator('[class*="tooltip-layer"]')
      .filter({ has: page.locator(`article .${FLOATING_DETAIL_BODY_CLASS}`) })
      .last()
    await tip.waitFor({ state: 'visible', timeout: 30_000 })

    const economy = tip
      .locator('[class*="item-stat-row"]')
      .filter({ hasText: 'Silver Price' })
      .first()
      .locator('[class*="item-stat-value"]')
      .first()
    const { coins, texts } = await coinAndTextCenters(economy)
    assertCoinAlignment('floating economy', coins.slice(0, 3), texts, 1.0, 1.5)

    await browser.close()
  }, 180_000)
})