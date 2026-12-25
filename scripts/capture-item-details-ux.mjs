import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const itemId = 'sorcerers-staff'
const itemName = "Sorcerer's Staff"

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage({ viewport: { width: 1400, height: 1000 } })

async function drillToItemRows() {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 300000 })
  await page.waitForTimeout(2000)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if ((await page.locator('[data-detail-trigger]').count()) > 0) return
    const card = page.locator('[class*="group-card"]').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(800)
  }
}

async function readyCatalog() {
  await drillToItemRows()
  let search = page.locator('#catalog-search, [class*="search-input"]').first()
  if (!(await search.isVisible().catch(() => false))) {
    const open = page.getByRole('button', { name: 'Search & filters' })
    if ((await open.count()) > 0) {
      await open.click()
      await page.waitForTimeout(400)
      search = page.locator('#catalog-search, [class*="search-input"]').first()
    }
  }
  await search.waitFor({ timeout: 120000 })
}

async function openSorcerersStaffDetails() {
  await page.goto(`${baseUrl.replace(/\/$/, '/')}#item=${itemId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 180000,
  })
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 300000 })
}

await openSorcerersStaffDetails()
await page.screenshot({ path: `${outDir}/details-page-sorcerers-staff-desktop.png`, fullPage: true })

const refinementSection = page.getByRole('heading', { name: /Refinement alternatives/i }).locator('xpath=ancestor::section[1]')
if ((await refinementSection.count()) > 0) {
  await refinementSection.first().scrollIntoViewIfNeeded()
  await refinementSection.first().screenshot({ path: `${outDir}/details-page-sorcerers-staff-refinement.png` })
} else {
  const refine = page.getByRole('heading', { name: /^Refinement$/i }).first()
  await refine.scrollIntoViewIfNeeded()
  await refine.locator('xpath=ancestor::section[1]').screenshot({ path: `${outDir}/details-page-sorcerers-staff-refinement.png` })
}

await page.setViewportSize({ width: 393, height: 852 })
await page.screenshot({ path: `${outDir}/details-page-sorcerers-staff-mobile-393.png`, fullPage: true })

await page.getByRole('button', { name: 'Back to catalog' }).click()
await readyCatalog()
await page.setViewportSize({ width: 1400, height: 1000 })
await page.getByRole('textbox', { name: /search/i }).first().fill(`"${itemName}"`)
await page.waitForTimeout(2500)
const rowShell = page.locator('[data-item-row]').first()
await rowShell.waitFor({ timeout: 120000 })
await rowShell.locator('button[data-detail-trigger]').hover()
await page.waitForTimeout(600)
await page.screenshot({ path: `${outDir}/catalog-hover-alt-pin-desktop.png`, fullPage: false })

await browser.close()
console.log('saved item details ux screenshots to', outDir, 'hash', itemId)