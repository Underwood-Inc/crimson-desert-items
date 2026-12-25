import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
  await page.locator('.search-input').first().waitFor({ timeout: 120_000 })
  await page.locator('.item-row, .group-card').first().waitFor({ timeout: 120_000 })
}

async function pickSelect(ariaLabel, optionLabel) {
  const trigger = page.getByRole('button', { name: ariaLabel, exact: true }).last()
  await trigger.click()
  const menu = page.locator('.portal-select-dropdown').last()
  await menu.waitFor({ state: 'visible', timeout: 10_000 })
  await menu.getByRole('option', { name: optionLabel, exact: true }).click()
  await page.waitForTimeout(600)
}

await ready()
await page.setViewportSize({ width: 1400, height: 900 })
await pickSelect('Category', 'Mounts')
const bis = page.getByRole('checkbox', { name: 'Best in slot' })
if (!(await bis.isChecked())) {
  await bis.check()
}
await page.waitForTimeout(1200)
await page.locator('.item-row').first().waitFor({ timeout: 30_000 })
await page.screenshot({ path: `${outDir}/mounts-best-in-slot.png`, fullPage: false })
console.log('wrote', `${outDir}/mounts-best-in-slot.png`)

await ready()
await pickSelect('Category', 'Weapons')
await page.getByRole('checkbox', { name: 'Best in slot' }).uncheck().catch(() => {})
await pickSelect('Category', 'Armor')
await pickSelect('Category', 'Mounts')
await pickSelect('Category', 'All categories')
await pickSelect('Category', 'Weapons')
const metricTrigger = page.getByRole('button', { name: 'Metric', exact: true }).last()
await metricTrigger.click()
await page.locator('.portal-select-dropdown').last().waitFor({ state: 'visible' })
await page.waitForTimeout(300)
await page.screenshot({ path: `${outDir}/category-metric-options.png`, fullPage: false })
console.log('wrote', `${outDir}/category-metric-options.png`)

await browser.close()