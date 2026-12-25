import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })

async function openItem(page, itemId) {
  await page.goto(`${baseUrl.replace(/\/$/, '/')}#item=${itemId}`, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 180_000 })
  await page.waitForTimeout(800)
}

async function drillToItemRows(page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  await page.waitForTimeout(2000)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if ((await page.locator('[data-detail-trigger]').count()) > 0) return
    const card = page.locator('[class*="group-card"]').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(800)
  }
}

const desktop = await context.newPage({ viewport: { width: 1280, height: 800 } })
await openItem(desktop, 'sorcerers-staff')
await desktop.locator('[data-embedded-layout="two"]').waitFor({ timeout: 60_000 })
await desktop.screenshot({ path: `${outDir}/details-two-col-desktop-1280.png`, fullPage: true })

const mobile = await context.newPage({ viewport: { width: 393, height: 852 } })
await openItem(mobile, 'sorcerers-staff')
await mobile.screenshot({ path: `${outDir}/details-two-col-mobile-393.png`, fullPage: true })

const simple = await context.newPage({ viewport: { width: 1280, height: 800 } })
await openItem(simple, 'iron-ore')
await simple.locator('[data-embedded-layout="single"]').waitFor({ timeout: 60_000 })
await simple.screenshot({ path: `${outDir}/details-simple-item-desktop.png`, fullPage: true })

await simple.getByRole('button', { name: 'Back to catalog' }).click()
await drillToItemRows(simple)
await simple.getByRole('textbox', { name: /search/i }).first().fill(`"Sorcerer's Staff"`)
await simple.waitForTimeout(2500)
const row = simple.locator('[data-item-row]').first()
await row.waitFor({ state: 'visible', timeout: 120_000 })
await row.locator('button[data-detail-trigger]').hover()
await simple.waitForTimeout(900)
await simple.screenshot({ path: `${outDir}/details-floating-tooltip-desktop-1280.png`, fullPage: false })

await browser.close()
console.log('saved two-column details screenshots to', outDir)