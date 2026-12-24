import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1400, height: 900 },
  serviceWorkers: 'block',
})
const page = await context.newPage()

await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page
  .locator('.search-input, .status-message')
  .first()
  .waitFor({ state: 'visible', timeout: 180000 })
await page.locator('.search-input').first().waitFor({ timeout: 180000 })
await page.screenshot({ path: `${outDir}/load-catalog-default.png`, fullPage: false })

await page.getByRole('button', { name: 'Crafting helper' }).click()
await page.waitForTimeout(1500)
await page.screenshot({ path: `${outDir}/load-crafting-helper.png`, fullPage: false })

await browser.close()
console.log('saved screenshots to', outDir)