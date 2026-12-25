import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
}

async function selectCategory(categoryLabel) {
  await page.getByLabel('Category').click()
  await page.getByRole('option', { name: new RegExp(categoryLabel) }).first().click()
  await page.waitForTimeout(800)
}

async function selectRarity(rarity) {
  await page.getByLabel('Rarity').click()
  await page.getByRole('option', { name: new RegExp(`^${rarity}`) }).first().click()
  await page.waitForTimeout(800)
}

await page.setViewportSize({ width: 1400, height: 900 })
await ready()

await selectCategory('Weapons')
await page.locator('[data-detail-trigger]').first().waitFor({ timeout: 60000 })
await page.screenshot({ path: `${outDir}/filtered-immediate-table.png`, fullPage: false })
console.log('wrote', `${outDir}/filtered-immediate-table.png`)

await ready()
await selectRarity('Legendary')
await page.getByLabel('Category').click()
await page.waitForTimeout(500)
await page.screenshot({ path: `${outDir}/faceted-category-options.png`, fullPage: false })
console.log('wrote', `${outDir}/faceted-category-options.png`)

await browser.close()