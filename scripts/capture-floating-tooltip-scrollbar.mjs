import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'
const SORCERERS_STAFF = "Sorcerer's Staff"
const BODY_CLASS = 'floating-detail-body'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage({ viewport: { width: 1280, height: 900 } })

await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
await page.waitForTimeout(2000)
for (let attempt = 0; attempt < 20; attempt += 1) {
  if ((await page.locator('[data-detail-trigger]').count()) > 0) break
  const card = page.locator('[class*="group-card"]').first()
  if ((await card.count()) === 0) break
  await card.click({ force: true })
  await page.waitForTimeout(800)
}

let search = page.locator('#catalog-search, [class*="search-input"]').first()
if (!(await search.isVisible().catch(() => false))) {
  await page.getByRole('button', { name: 'Search & filters' }).click()
  await page.waitForTimeout(400)
  search = page.locator('#catalog-search, [class*="search-input"]').first()
}
await search.fill(`"${SORCERERS_STAFF}"`)
await page.waitForTimeout(2500)

const row = page.locator('[data-item-row]').filter({ hasText: SORCERERS_STAFF }).first()
await row.waitFor({ state: 'visible', timeout: 60_000 })
await row.locator('button[data-detail-trigger]').hover()
await page.waitForTimeout(700)
await page.getByRole('button', { name: 'Pin tooltip' }).last().click()
await page.waitForTimeout(600)

const tip = page
  .locator('[class*="tooltip-layer"]')
  .filter({ has: page.getByRole('heading', { name: SORCERERS_STAFF, exact: true }) })
  .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
  .last()
await tip.waitFor({ state: 'visible', timeout: 30_000 })
await tip.evaluate((layer) => {
  layer.style.top = '40px'
  const left = Math.max(16, Math.min(320, Math.round((window.innerWidth - layer.offsetWidth) / 2)))
  layer.style.left = `${left}px`
})
await page.waitForTimeout(200)
const body = tip.locator(`.${BODY_CLASS}`)

await body.evaluate((element) => {
  const refinement = [...element.querySelectorAll('h3')].find(
    (heading) => heading.textContent?.trim().toUpperCase() === 'REFINEMENT',
  )
  refinement?.scrollIntoView({ block: 'start' })
})
await page.waitForTimeout(450)
await tip.screenshot({ path: `${outDir}/floating-tooltip-scrollbar-refinement.png` })
console.log('wrote', `${outDir}/floating-tooltip-scrollbar-refinement.png`)

await body.evaluate((element) => {
  element.scrollTop = element.scrollHeight
})
await page.waitForTimeout(450)
await tip.screenshot({ path: `${outDir}/floating-tooltip-scrollbar-bottom.png` })
console.log('wrote', `${outDir}/floating-tooltip-scrollbar-bottom.png`)

await browser.close()