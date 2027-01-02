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
const BLACK_FOREST_RABBIT_ID = 'pet-black-forest-rabbit'
const BOARHOUND_ID = 'pet-boarhound'
const GUARD_DOG_BOARHOUND_ID = 'pet-guard-dog-boarhound'
const COOT_FOOD_ENTRY_COUNT = 88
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

async function openFoodTrustSection(page: import('playwright').Page) {
  const section = page.getByRole('button', { name: /Food's Trust Points/i })
  await section.waitFor({ timeout: 60_000 })
  if ((await section.getAttribute('aria-expanded')) !== 'true') {
    await section.click()
  }
  await page.getByPlaceholder('Search food items').waitFor({ state: 'visible', timeout: 60_000 })
}

function foodTrustSection(page: import('playwright').Page) {
  return page.locator('[data-detail-accordion-section*="Food"][data-detail-accordion-section*="Trust"]')
}

async function foodTrustRowTexts(page: import('playwright').Page): Promise<string[]> {
  const table = foodTrustSection(page).locator('table').first()
  return table.locator('tbody tr').evaluateAll((rows) =>
    rows
      .filter((row) => row.querySelectorAll('td').length >= 2)
      .map((row) => {
        const cells = row.querySelectorAll('td')
        const item = cells[0]?.textContent?.trim() ?? ''
        const points = cells[1]?.textContent?.trim() ?? ''
        return `${item}|${points}`
      }),
  )
}

function parsePointsLabel(label: string): number {
  const match = /^\+([\d,]+)$/.exec(label.trim())
  if (!match) return -1
  return Number(match[1]!.replace(/,/g, ''))
}

async function assertFoodTrustTableFitsViewport(page: import('playwright').Page, viewportWidth: number) {
  await page.setViewportSize({ width: viewportWidth, height: 800 })
  await openPet(page, COOT_ID)
  await openFoodTrustSection(page)

  const fit = await foodTrustSection(page).evaluate((section) => {
    const container = section.querySelector('[data-table-scrollport]') as HTMLElement | null
    const table = section.querySelector('table') as HTMLElement | null
    if (!container || !table) {
      return { ok: false as const, reason: 'missing table or scroll container' }
    }
    const containerWidth = container.clientWidth
    const tableWidth = table.getBoundingClientRect().width
    if (Math.abs(tableWidth - containerWidth) > 2) {
      return {
        ok: false as const,
        reason: `table width ${tableWidth}px !== container ${containerWidth}px`,
      }
    }
    const boundsLeft = container.getBoundingClientRect().left
    const boundsRight = boundsLeft + containerWidth

    const pointsHeaderButton = section.querySelector(
      'thead th:last-child button',
    ) as HTMLElement | null
    if (pointsHeaderButton) {
      const label = pointsHeaderButton.querySelector('span') as HTMLElement | null
      if (label && label.scrollWidth > label.clientWidth + 1) {
        return { ok: false as const, reason: 'Trust Points header text truncated' }
      }
      if (pointsHeaderButton.innerText && !/trust points/i.test(pointsHeaderButton.innerText)) {
        return { ok: false as const, reason: `header text wrong: ${pointsHeaderButton.innerText}` }
      }
      const headerBox = pointsHeaderButton.getBoundingClientRect()
      if (headerBox.right > boundsRight + 0.5 || headerBox.left < boundsLeft - 0.5) {
        return { ok: false as const, reason: 'Trust Points header clipped horizontally' }
      }
    }

    const pointCells = section.querySelectorAll('tbody tr td:nth-child(2)')
    let checked = 0
    for (const cell of pointCells) {
      const row = cell.closest('tr')
      if (!row || row.querySelectorAll('td').length < 2) continue
      const value = cell.textContent?.trim() ?? ''
      if (!value) continue
      const box = cell.getBoundingClientRect()
      if (box.right > boundsRight + 0.5 || box.left < boundsLeft - 0.5) {
        return { ok: false as const, reason: `points cell clipped: ${value}` }
      }
      checked += 1
      if (checked >= 8) break
    }
    if (checked === 0) {
      return { ok: false as const, reason: 'no visible trust point values' }
    }
    return { ok: true as const, containerWidth, tableWidth, visiblePoints: checked }
  })

  if (!fit.ok) {
    throw new Error(fit.reason)
  }
  return fit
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
        await openFoodTrustSection(page)
        const beaverBody = await page.locator('body').innerText()
        expect(beaverBody).toContain('Rough Tree Branch')
        expect(beaverBody).toContain('Rough and Sturdy Tree Branch')
        expect(beaverBody).toContain('Raspberry')
        expect(beaverBody).toContain('Golden Apple')
        await page.getByText('Favorite food', { exact: true }).waitFor({ timeout: 30_000 })
        expect(beaverBody).not.toMatch(/Item #\d+/)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-beaver-food-trust-${viewport.name}.png`),
          fullPage: true,
        })

        await openPet(page, COOT_ID)
        await openFoodTrustSection(page)
        const cootSection = page.getByRole('button', { name: /Food's Trust Points/i })
        const cootSectionLabel = await cootSection.innerText()
        expect(cootSectionLabel).toMatch(new RegExp(String(COOT_FOOD_ENTRY_COUNT)))
        expect(await page.locator('body').innerText()).toContain('Golden Apple')
        await page.getByText('Favorite food', { exact: true }).waitFor({ timeout: 30_000 })
        const dataRowCount = await foodTrustSection(page)
          .locator('tbody tr')
          .evaluateAll((rows) => rows.filter((row) => row.querySelectorAll('td').length >= 2).length)
        expect(dataRowCount).toBeGreaterThan(0)
        expect(dataRowCount).toBeLessThanOrEqual(COOT_FOOD_ENTRY_COUNT)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-coot-food-trust-after-${viewport.name}.png`),
          fullPage: true,
        })

        await openPet(page, BLACK_FOREST_RABBIT_ID)
        await openFoodTrustSection(page)
        const rabbitBody = await page.locator('body').innerText()
        expect(rabbitBody).toContain('Rough Tree Branch')
        expect(rabbitBody).toMatch(/\+35/)
        expect(rabbitBody).toContain('Golden Apple')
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

  test('favorite callout vs in-list marker for beaver, coot, boarhound, guard dog', async () => {
    const browser = await chromium.launch()
    try {
      for (const viewport of [
        { width: 1280, suffix: '1280' },
        { width: 393, suffix: '393' },
      ] as const) {
        const page = await browser.newPage({ viewport: { width: viewport.width, height: 800 } })

        await openPet(page, BEAVER_ID)
        await openFoodTrustSection(page)
        await page.getByText('Favorite food', { exact: true }).waitFor({ timeout: 30_000 })
        expect(await foodTrustSection(page).getByText('(Favorite +100)').count()).toBe(0)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-beaver-favorite-ux-${viewport.suffix}.png`),
          fullPage: true,
        })

        await openPet(page, COOT_ID)
        await openFoodTrustSection(page)
        await page.getByText('Favorite food', { exact: true }).waitFor({ timeout: 30_000 })
        expect(await foodTrustSection(page).getByText('(Favorite +100)').count()).toBe(0)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-coot-favorite-ux-${viewport.suffix}.png`),
          fullPage: true,
        })

        await openPet(page, BOARHOUND_ID)
        await openFoodTrustSection(page)
        await page.getByText('Favorite food', { exact: true }).waitFor({ timeout: 30_000 })
        const boarhoundFood = foodTrustSection(page)
        await boarhoundFood.getByPlaceholder('Search food items').fill('Lean Bird Meat')
        await boarhoundFood.getByText('(Favorite +35)').waitFor({ timeout: 60_000 })
        expect(await boarhoundFood.locator('tbody tr').filter({ has: page.locator('td') }).count()).toBe(1)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-boarhound-favorite-ux-${viewport.suffix}.png`),
          fullPage: true,
        })

        await openPet(page, GUARD_DOG_BOARHOUND_ID)
        await openFoodTrustSection(page)
        await page.getByText('Favorite food', { exact: true }).waitFor({ timeout: 30_000 })
        const guardFood = foodTrustSection(page)
        await guardFood.getByPlaceholder('Search food items').fill('Fine Meat')
        await guardFood.getByText('(Favorite +35)').waitFor({ timeout: 60_000 })
        expect(await guardFood.locator('tbody tr').filter({ has: page.locator('td') }).count()).toBe(1)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-guard-dog-boarhound-favorite-ux-${viewport.suffix}.png`),
          fullPage: true,
        })

        await page.close()
      }
    } finally {
      await browser.close()
    }
  }, 360_000)

  test('coot food trust table sorts and filters', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    try {
      await openPet(page, COOT_ID)
      await openFoodTrustSection(page)

      const defaultRows = await foodTrustRowTexts(page)
      expect(defaultRows.length).toBeGreaterThan(1)
      const defaultPoints = defaultRows.slice(0, 5).map((row) => parsePointsLabel(row.split('|')[1] ?? ''))
      for (let index = 1; index < defaultPoints.length; index += 1) {
        expect(defaultPoints[index - 1]!).toBeGreaterThanOrEqual(defaultPoints[index]!)
      }

      const itemSortHeader = foodTrustSection(page).getByRole('button', { name: 'Item', exact: true })
      await itemSortHeader.click()
      expect(await itemSortHeader.getAttribute('aria-sort')).toBe('ascending')
      const afterItem = await foodTrustRowTexts(page)
      const names = afterItem.map((row) => row.split('|')[0] ?? '')
      const sortedAsc = [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
      expect(names.slice(0, Math.min(8, names.length))).toEqual(sortedAsc.slice(0, Math.min(8, names.length)))

      await itemSortHeader.click()
      expect(await itemSortHeader.getAttribute('aria-sort')).toBe('descending')

      const pointsSortHeader = foodTrustSection(page).getByRole('button', { name: 'Trust Points', exact: true })
      await pointsSortHeader.click()
      expect(await pointsSortHeader.getAttribute('aria-sort')).toBe('descending')
      await pointsSortHeader.click()
      expect(await pointsSortHeader.getAttribute('aria-sort')).toBe('ascending')

      const search = foodTrustSection(page).getByPlaceholder('Search food items')
      await search.fill('ricefish')
      const filtered = await foodTrustRowTexts(page)
      expect(filtered.length).toBeGreaterThan(0)
      expect(filtered.every((row) => row.toLowerCase().includes('ricefish'))).toBe(true)
    } finally {
      await page.close()
      await browser.close()
    }
  }, 180_000)

  test('coot food trust table fits container and shows points at mobile and desktop widths', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage()
    try {
      for (const width of [360, 393, 412] as const) {
        const fit = await assertFoodTrustTableFitsViewport(page, width)
        expect(fit.visiblePoints).toBeGreaterThan(0)
      }
      const desktopFit = await assertFoodTrustTableFitsViewport(page, 1280)
      expect(desktopFit.tableWidth).toBeGreaterThan(400)

      await page.setViewportSize({ width: 1280, height: 800 })
      await page.screenshot({
        path: path.join(artifactsDir, 'pet-coot-food-trust-after-desktop.png'),
        fullPage: true,
      })
      await page.setViewportSize({ width: 393, height: 852 })
      await page.screenshot({
        path: path.join(artifactsDir, 'pet-coot-food-trust-after-393px.png'),
        fullPage: true,
      })
      await page.setViewportSize({ width: 360, height: 800 })
      await page.screenshot({
        path: path.join(artifactsDir, 'pet-coot-food-trust-after-360px.png'),
        fullPage: true,
      })
    } finally {
      await page.close()
      await browser.close()
    }
  }, 180_000)

  test('food trust table header spacing aligns with body and clears search field', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage()
    try {
      for (const viewport of [
        { name: 'desktop', width: 1280, height: 800 },
        { name: '393', width: 393, height: 852 },
      ] as const) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height })
        await openPet(page, COOT_ID)
        await openFoodTrustSection(page)

        const spacing = await foodTrustSection(page).evaluate((section) => {
          const search = section.querySelector(
            'input[placeholder*="Search"]',
          ) as HTMLInputElement | null
          const firstTh = section.querySelector('thead th') as HTMLElement | null
          const firstTd = section.querySelector('tbody tr td:first-child') as HTMLElement | null
          const lastTh = section.querySelector('thead th:last-child') as HTMLElement | null
          const lastTd = section.querySelector('tbody tr td:nth-child(2)') as HTMLElement | null
          if (!search || !firstTh || !firstTd || !lastTh || !lastTd) {
            return { ok: false as const, reason: 'missing search, header, or body cells' }
          }
          const gap = firstTh.getBoundingClientRect().top - search.getBoundingClientRect().bottom
          if (gap <= 0.5) {
            return { ok: false as const, reason: `search-to-header gap ${gap}px` }
          }
          const thPadL = parseFloat(getComputedStyle(firstTh).paddingLeft)
          const thPadR = parseFloat(getComputedStyle(firstTh).paddingRight)
          const tdPadL = parseFloat(getComputedStyle(firstTd).paddingLeft)
          const tdPadR = parseFloat(getComputedStyle(firstTd).paddingRight)
          if (thPadR + 0.25 < tdPadR || thPadL + 0.25 < tdPadL) {
            return {
              ok: false as const,
              reason: `column 1 horizontal padding th(${thPadL},${thPadR}) < td(${tdPadL},${tdPadR})`,
            }
          }
          const th2R = parseFloat(getComputedStyle(lastTh).paddingRight)
          const td2R = parseFloat(getComputedStyle(lastTd).paddingRight)
          if (th2R + 0.25 < td2R) {
            return {
              ok: false as const,
              reason: `column 2 padding-right th ${th2R} < td ${td2R}`,
            }
          }
          return { ok: true as const, gap }
        })
        expect(spacing.ok, spacing.ok ? undefined : spacing.reason).toBe(true)

        const headerShot = foodTrustSection(page).locator('thead').first()
        await headerShot.scrollIntoViewIfNeeded()
        await headerShot.screenshot({
          path: path.join(artifactsDir, `table-header-spacing-after-${viewport.name}.png`),
        })
      }
    } finally {
      await page.close()
      await browser.close()
    }
  }, 180_000)
})