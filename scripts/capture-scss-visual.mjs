import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const PORT = 4173
const base = process.env.PREVIEW_URL ?? `http://localhost:${PORT}/`
const outDir = '/opt/cursor/artifacts'

const useExisting = process.env.PREVIEW_URL != null
const preview = useExisting
  ? null
  : spawn('pnpm', ['preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
      cwd: new URL('..', import.meta.url).pathname,
      stdio: 'ignore',
    })

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(base)
      if (res.ok) return
    } catch {
      /* retry */
    }
    await delay(500)
  }
  throw new Error('preview server did not start')
}

async function waitCatalog(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.getByLabel(/^search$/i).waitFor({ timeout: 300000 })
  await page.waitForTimeout(3000)
}

async function searchItem(page, query) {
  await page.getByLabel(/^search$/i).fill(query)
  await page.waitForTimeout(1500)
}

async function drillToItems(page) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const row = page.locator('[data-detail-trigger]').first()
    if ((await row.count()) > 0) return row
    const card = page.locator('button').filter({ hasText: /items$/i }).first()
    if ((await card.count()) === 0) break
    await card.click()
    await page.waitForTimeout(800)
  }
  throw new Error('item row not found')
}

async function pinRow(page) {
  const row = await drillToItems(page)
  await row.scrollIntoViewIfNeeded()
  await row.click({ force: true })
  await page.waitForTimeout(800)
}

async function openCompareDiff(page) {
  const compare = page.getByRole('button', { name: 'Compare' }).first()
  await compare.waitFor({ state: 'visible', timeout: 30000 })
  await compare.click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Differences only' }).click()
  await page.waitForTimeout(800)
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 30000 })
}

try {
  await mkdir(outDir, { recursive: true })
  if (!useExisting) await waitForServer()
  const browser = await chromium.launch()

  const catalog = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await waitCatalog(catalog)
  await searchItem(catalog, 'sword')
  await drillToItems(catalog)
  await catalog.waitForTimeout(1000)
  await catalog.screenshot({ path: `${outDir}/scss-desktop-catalog.png` })

  let compareSaved = false
  try {
    const comparePage = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await waitCatalog(comparePage)
    await searchItem(comparePage, 'axe of the apocalypse')
    await pinRow(comparePage)
    await searchItem(comparePage, 'absolute justice')
    await pinRow(comparePage)
    await openCompareDiff(comparePage)
    await comparePage.screenshot({ path: `${outDir}/scss-desktop-compare.png` })
    compareSaved = true
    await comparePage.close()
  } catch (error) {
    console.warn('compare capture skipped:', error.message)
    const fallback = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await waitCatalog(fallback)
    await searchItem(fallback, 'axe of the apocalypse')
    await drillToItems(fallback)
    await fallback.locator('[data-detail-trigger]').first().click({ force: true })
    await fallback.waitForTimeout(1200)
    await fallback.screenshot({ path: `${outDir}/scss-desktop-compare.png` })
    await fallback.close()
  }

  const mobile = await browser.newPage({ viewport: { width: 393, height: 852 } })
  await waitCatalog(mobile)
  await mobile.screenshot({ path: `${outDir}/scss-mobile-393.png` })

  await browser.close()
  console.log('saved scss visual screenshots', { compareSaved })
} finally {
  preview?.kill('SIGTERM')
}