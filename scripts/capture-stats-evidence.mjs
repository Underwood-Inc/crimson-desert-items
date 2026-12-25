import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage()

async function waitCatalog() {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.waitForTimeout(2000)
}

async function searchItem(query) {
  const input = page.locator('.search-input').first()
  await input.fill(query)
  await page.waitForTimeout(1200)
}

async function firstItemRow() {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const row = page.locator('[data-detail-trigger].item-row').first()
    if ((await row.count()) > 0) {
      await row.scrollIntoViewIfNeeded()
      return row
    }
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) break
    await card.click()
    await page.waitForTimeout(800)
  }
  throw new Error('item row not found')
}

async function hoverFirstRow() {
  const row = await firstItemRow()
  await row.hover()
  await page.waitForTimeout(700)
}

async function pinFirstRow() {
  const row = await firstItemRow()
  await row.hover()
  await page.waitForTimeout(400)
  await row.click()
  await page.waitForTimeout(500)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(500)
}

async function openCompareDiff() {
  const pinned = page.locator('.tooltip-layer.is-pinned')
  await pinned.first().waitFor({ state: 'visible', timeout: 30000 })
  if ((await pinned.count()) < 2) throw new Error(`need 2 pinned tooltips, saw ${await pinned.count()}`)
  const compare = page.getByRole('button', { name: 'Compare' }).first()
  await compare.waitFor({ state: 'visible', timeout: 30000 })
  await compare.click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Differences only' }).click()
  await page.waitForTimeout(600)
  const dialog = page.locator('.compare-dialog')
  await dialog.waitFor({ state: 'visible', timeout: 30000 })
}

await waitCatalog()

await searchItem('axe of the apocalypse')
await pinFirstRow()

await searchItem('absolute justice')
await pinFirstRow()

await openCompareDiff()
await page.setViewportSize({ width: 1280, height: 800 })
await page.waitForTimeout(400)
await page.locator('.compare-dialog').screenshot({ path: `${outDir}/stats-pinned-comparison.png` })
console.log('wrote', `${outDir}/stats-pinned-comparison.png`)
await page.locator('.compare-dialog-close').click()
await page.waitForTimeout(400)

await searchItem('axe of the apocalypse')
await hoverFirstRow()
const tip = page.locator('.tooltip-layer:not(.is-pinned)').last()
await tip.waitFor({ state: 'visible', timeout: 30000 })
await page.setViewportSize({ width: 1280, height: 800 })
await tip.screenshot({ path: `${outDir}/stats-desktop-detail.png` })
console.log('wrote', `${outDir}/stats-desktop-detail.png`)

async function mobileTooltipShot(page, width, height, filename) {
  await page.setViewportSize({ width, height })
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.getByRole('button', { name: 'Search & filters' }).click()
  await page.locator('#catalog-search').fill('axe of the apocalypse')
  await page.waitForTimeout(1200)
  await page.locator('.side-sheet-close').click()
  await page.waitForTimeout(600)
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if ((await page.locator('[data-detail-trigger].item-row').count()) > 0) break
    await page.locator('.group-card').first().click({ force: true })
    await page.waitForTimeout(800)
  }
  await page.locator('[data-detail-trigger].item-row').first().hover()
  await page.waitForTimeout(800)
  await page.locator('.tooltip-layer:not(.is-pinned)').last().waitFor({ state: 'visible', timeout: 30000 })
  await page.screenshot({ path: `${outDir}/${filename}`, fullPage: false })
  console.log('wrote', `${outDir}/${filename}`)
}

const mobile393 = await context.newPage()
await mobileTooltipShot(mobile393, 393, 852, 'stats-mobile-393.png')
await mobile393.close()

const mobile360 = await context.newPage()
await mobileTooltipShot(mobile360, 360, 800, 'stats-mobile-360.png')
await mobile360.close()

await browser.close()