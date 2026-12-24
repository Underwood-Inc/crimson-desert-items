import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()

async function ready(viewportWidth) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
  if (viewportWidth <= 767) {
    await page.locator('.mobile-chrome-bar').waitFor({ timeout: 120_000 })
  } else {
    await page.locator('.search-input').first().waitFor({ timeout: 120_000 })
  }
  await page.locator('.item-row, .group-card').first().waitFor({ timeout: 120_000 })
}

async function openMobileFilters() {
  await page.getByRole('button', { name: 'Search & filters' }).click()
  await page.locator('.side-sheet-panel .search-input').first().waitFor({ timeout: 10_000 })
}

async function pickSelect(ariaLabel, optionLabel) {
  const trigger = page.getByRole('button', { name: ariaLabel, exact: true }).last()
  await trigger.click()
  const menu = page.locator('.portal-select-dropdown').last()
  await menu.waitFor({ state: 'visible', timeout: 10_000 })
  await menu.getByRole('option', { name: optionLabel, exact: true }).click()
  await menu.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {})
  await page.waitForTimeout(600)
}

async function applyArmorAttackBestInSlot(mobile) {
  if (mobile) await openMobileFilters()
  await pickSelect('Category', 'Armor')
  await pickSelect('Metric', 'Combat · Attack')
  const bis = page.getByRole('checkbox', { name: 'Best in slot' })
  if (!(await bis.isChecked())) {
    await bis.check()
  }
  await page.waitForTimeout(1200)
  if (mobile) {
    await page.locator('.side-sheet-close').click()
    await page.waitForTimeout(400)
  }
  await page.locator('.result-summary-details').waitFor({ timeout: 30_000 })
  await page.locator('.item-row').first().waitFor({ timeout: 30_000 })
}

async function snap(name, width, action) {
  await page.setViewportSize({ width, height: 900 })
  const mobile = width <= 767
  await ready(width)
  if (action) await action(mobile)
  await page.waitForTimeout(800)
  const path = `${outDir}/${name}`
  await page.screenshot({ path, fullPage: false })
  console.log('wrote', path)
}

await snap('result-summary-desktop-collapsed.png', 1400, async (mobile) => {
  await applyArmorAttackBestInSlot(mobile)
})

await snap('result-summary-desktop-expanded.png', 1400, async (mobile) => {
  await applyArmorAttackBestInSlot(mobile)
  await page.locator('.result-summary-details summary').click()
  await page.waitForTimeout(400)
})

await snap('result-summary-mobile-collapsed.png', 390, async (mobile) => {
  await applyArmorAttackBestInSlot(mobile)
})

await browser.close()