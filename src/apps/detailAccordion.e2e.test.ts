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
const SORCERERS_STAFF_ID = 'sorcerers-staff'
const IRON_ORE_ID = 'iron-ore'
const PET_COOT_ID = 'pet-coot'
const NPC_TRUST_TITLE = 'NPC Trust Reward'
const DISPATCH_TITLE = 'Dispatch Operations'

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

async function openItemDetails(page: Page, itemId: string) {
  await page.goto(`${baseUrl.replace(/\/$/, '/')}#item=${encodeURIComponent(itemId)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  await waitForCatalogReady(page)
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 120_000 })
  await page.locator('[data-detail-accordion-section]').first().waitFor({ timeout: 90_000 })
}

function accordionTrigger(page: Page, title: string) {
  return page.locator(`[data-detail-accordion-section="${title}"] button`).first()
}

async function assertAccordionTitlesNotSmallerThanBody(page: Page) {
  const failures = await page.evaluate(() => {
    const sections = document.querySelectorAll('[data-detail-accordion-section]')
    const problems: string[] = []
    for (const section of sections) {
      const title = section.querySelector('[class*="detail-accordion-section__title"]')
      const panel = section.querySelector('[class*="detail-accordion-section__panel"]')
      if (!(title instanceof HTMLElement) || !(panel instanceof HTMLElement)) continue
      const titleSize = parseFloat(getComputedStyle(title).fontSize)
      const bodySelectors = [
        'p',
        'li',
        '[class*="detail-entry-table__td"]',
        '[class*="dispatch-operation-card__name"]',
        '[class*="dispatch-operation-card__location"]',
        '[class*="dispatch-operation-card__details"]',
        '[class*="tooltip-step"]',
        '[class*="tooltip-note"]',
      ].join(', ')
      let maxBody = parseFloat(getComputedStyle(panel).fontSize)
      for (const el of panel.querySelectorAll(bodySelectors)) {
        if (!(el instanceof HTMLElement)) continue
        if (el.matches('[class*="badge"], th, [class*="detail-entry-table__th"]')) continue
        const size = parseFloat(getComputedStyle(el).fontSize)
        if (size > maxBody) maxBody = size
      }
      if (titleSize + 0.25 < maxBody) {
        problems.push(
          `${section.getAttribute('data-detail-accordion-section')}: title ${titleSize}px < body ${maxBody}px`,
        )
      }
    }
    return problems
  })
  expect(failures, failures.join('; ')).toEqual([])
}

async function screenshotAccordionSurfaces(
  page: Page,
  itemId: string,
  filePrefix: string,
  viewport: { width: number; height: number },
) {
  await page.setViewportSize(viewport)
  await openItemDetails(page, itemId)
  const main = page.locator('main').first()
  await main.screenshot({
    path: path.join(artifactsDir, `${filePrefix}-collapsed-${viewport.width}.png`),
  })
  const sections = page.locator('[data-detail-accordion-section]')
  const count = await sections.count()
  for (let index = 0; index < Math.min(count, 4); index += 1) {
    const trigger = sections.nth(index).locator('button').first()
    if ((await trigger.getAttribute('aria-expanded')) === 'false') {
      await trigger.click()
    }
  }
  await page.waitForTimeout(300)
  await main.screenshot({
    path: path.join(artifactsDir, `${filePrefix}-expanded-${viewport.width}.png`),
  })
}

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) {
      throw new Error('pnpm build failed before detail accordion e2e')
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
}, 240_000)

afterAll(() => {
  previewProc?.kill('SIGTERM')
})

describe('item details accordion sections (Playwright)', () => {
  test('embedded and floating surfaces with NPC Trust table UX and screenshots', async () => {
    const browser = await chromium.launch()
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage({ viewport: { width: 1280, height: 800 } })

    await openItemDetails(page, SORCERERS_STAFF_ID)
    expect(await page.locator('[data-detail-accordion-section]').count()).toBeGreaterThan(4)
    const refinementSection = page.locator(`[data-detail-accordion-section="${CATALOG_COPY.refinement}"]`)
    await refinementSection.scrollIntoViewIfNeeded()
    const refinementTrigger = refinementSection.locator('button').first()
    if ((await refinementTrigger.getAttribute('aria-expanded')) === 'false') {
      await refinementTrigger.click()
    }
    await refinementSection.locator('[class*="refine-track"]').first().waitFor({ state: 'visible', timeout: 30_000 })
    expect(await refinementSection.locator('[class*="refine-gauge-head"] h3').count()).toBe(0)
    await page.screenshot({
      path: path.join(artifactsDir, 'details-accordion-sorcerers-staff-desktop-1280.png'),
      fullPage: true,
    })

    await page.getByRole('button', { name: 'Back to catalog' }).click()
    await openItemDetails(page, IRON_ORE_ID)

    const npcSection = page.locator(`[data-detail-accordion-section="${NPC_TRUST_TITLE}"]`)
    await npcSection.waitFor({ state: 'visible', timeout: 30_000 })
    const npcTrigger = accordionTrigger(page, NPC_TRUST_TITLE)
    expect(await npcTrigger.getAttribute('aria-expanded')).toBe('false')
    expect(await npcTrigger.innerText()).toMatch(/\d+\s*NPCs?|\bNPC\b/i)
    await page.screenshot({
      path: path.join(artifactsDir, 'details-accordion-iron-ore-npc-trust-collapsed-1280.png'),
      fullPage: true,
    })

    const dispatchSection = page.locator(`[data-detail-accordion-section="${DISPATCH_TITLE}"]`)
    await dispatchSection.scrollIntoViewIfNeeded()
    const dispatchTrigger = accordionTrigger(page, DISPATCH_TITLE)
    expect(await dispatchTrigger.getAttribute('aria-expanded')).toBe('false')
    expect(await dispatchTrigger.innerText()).toMatch(/8\s*operations?/i)
    await dispatchTrigger.click()
    expect(await dispatchTrigger.getAttribute('aria-expanded')).toBe('true')
    await page.locator('[class*="dispatch-operation-card__name"]').first().waitFor({ state: 'visible' })
    await page.locator('[class*="dispatch-operation-card__chance"]').first().waitFor({ state: 'visible' })

    await npcTrigger.click()
    expect(await npcTrigger.getAttribute('aria-expanded')).toBe('true')
    await page.getByRole('columnheader', { name: CATALOG_COPY.npcTrustColumnNpc }).waitFor({ state: 'visible' })
    await page.getByRole('columnheader', { name: CATALOG_COPY.npcTrustColumnChance }).waitFor({ state: 'visible' })
    await page.locator('[class*="detail-entry-table__intro"]').first().waitFor({ state: 'visible' })
    expect(await page.locator('[class*="detail-entry-table__chance-badge"]').count()).toBeGreaterThan(0)
    await page.screenshot({
      path: path.join(artifactsDir, 'details-accordion-iron-ore-desktop-1280.png'),
      fullPage: true,
    })

    await page.setViewportSize({ width: 393, height: 852 })
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => window.innerWidth)).toBe(393)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2),
    ).toBe(true)
    await page.screenshot({
      path: path.join(artifactsDir, 'details-accordion-mobile-393.png'),
      fullPage: true,
    })

    await page.setViewportSize({ width: 1280, height: 800 })
    await openItemDetails(page, IRON_ORE_ID)
    await page.getByRole('button', { name: CATALOG_COPY.pinItem }).click()
    await page.waitForTimeout(800)
    const pinnedCard = page
      .locator('[class*="tooltip-layer"]')
      .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
      .last()
    await pinnedCard.waitFor({ state: 'visible', timeout: 30_000 })
    const floatNpc = pinnedCard.locator(`[data-detail-accordion-section="${NPC_TRUST_TITLE}"]`)
    await floatNpc.scrollIntoViewIfNeeded()
    await floatNpc.waitFor({ state: 'visible', timeout: 30_000 })
    await floatNpc.locator('button').click()
    await floatNpc.locator('[class*="detail-entry-table__table"]').waitFor({ state: 'visible' })
    await floatNpc.locator('[class*="detail-entry-table__chance-badge"]').first().waitFor({ state: 'visible' })
    const floatTooltipBody = pinnedCard.locator('[class*="tooltip-body"]')
    await floatNpc.locator('[class*="detail-entry-table__table"]').scrollIntoViewIfNeeded()
    await floatTooltipBody.evaluate((body) => {
      const table = body.querySelector('[class*="detail-entry-table__table"]')
      if (!(table instanceof HTMLElement)) return
      const bodyRect = body.getBoundingClientRect()
      const tableRect = table.getBoundingClientRect()
      body.scrollTop += tableRect.top - bodyRect.top - 12
    })
    await page.waitForTimeout(250)
    await floatNpc.locator('[class*="detail-entry-table__row"]').first().waitFor({ state: 'visible' })
    await pinnedCard.screenshot({
      path: path.join(artifactsDir, 'details-accordion-floating-tooltip-1280.png'),
    })

    await browser.close()
  }, 300_000)

  test('accordion titles are at least as large as section body text (pet, weapon, material)', async () => {
    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    try {
      for (const [itemId, label] of [
        [PET_COOT_ID, 'coot'],
        [SORCERERS_STAFF_ID, 'staff'],
        [IRON_ORE_ID, 'iron-ore'],
      ] as const) {
        for (const viewport of [
          { width: 1280, height: 800 },
          { width: 393, height: 852 },
        ]) {
          await screenshotAccordionSurfaces(page, itemId, `accordion-after-${label}`, viewport)
          await assertAccordionTitlesNotSmallerThanBody(page)
        }
      }
    } finally {
      await page.close()
      await browser.close()
    }
  }, 360_000)
})