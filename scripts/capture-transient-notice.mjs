import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })

async function openCatalog(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.waitForTimeout(1500)
}

async function catalogSearch(page) {
  return page.getByPlaceholder('Search items...')
}

async function drillToItemRows(page) {
  const search = await catalogSearch(page)
  await search.waitFor({ state: 'visible', timeout: 60000 })
  await search.fill('')
  await page.waitForTimeout(400)
  await search.fill('amaranth')
  await page.waitForTimeout(1200)
  const materials = page.locator('.group-card').filter({ hasText: /^Materials$/ })
  if ((await materials.count()) > 0) {
    await materials.first().click()
    await page.waitForTimeout(900)
  }
  const rows = page.locator('[data-detail-trigger]')
  await rows.first().waitFor({ state: 'visible', timeout: 60000 })
}

function itemRows(page) {
  return page.locator('[data-detail-trigger]')
}

async function pinFromRow(page, index) {
  const row = itemRows(page).nth(index)
  await row.waitFor({ state: 'visible', timeout: 60000 })
  await row.click()
  await page.waitForTimeout(400)
}

async function unpinFirstPinned(page) {
  const unpin = page.getByRole('button', { name: 'Unpin tooltip' }).last()
  await unpin.waitFor({ state: 'visible', timeout: 30000 })
  await unpin.click({ force: true })
  await page.waitForTimeout(400)
}

async function noticeLocator(page) {
  return page.getByTestId('transient-notice')
}

async function runFlow(page, label) {
  await openCatalog(page)
  await drillToItemRows(page)
  await pinFromRow(page, 0)
  await pinFromRow(page, 1)
  await pinFromRow(page, 2)
  await pinFromRow(page, 3)

  const notice = await noticeLocator(page)
  await notice.waitFor({ state: 'visible', timeout: 10000 })

  await notice.screenshot({ path: `${outDir}/transient-notice-${label}-limit.png` })
  console.log('wrote', `${outDir}/transient-notice-${label}-limit.png`)

  await unpinFirstPinned(page)
  await notice.waitFor({ state: 'hidden', timeout: 5000 })

  await pinFromRow(page, 3)
  await notice.waitFor({ state: 'hidden', timeout: 2000 })

  await page.waitForTimeout(4500)
  await notice.waitFor({ state: 'hidden', timeout: 5000 })
  console.log(`${label}: flow ok — notice dismissed after unpin/pin and auto-timeout`)
}

const desktop = await context.newPage({ viewport: { width: 1280, height: 800 } })
await runFlow(desktop, 'desktop-1280')

const mobile = await context.newPage({ viewport: { width: 393, height: 852 } })
await openCatalog(mobile)
await drillToItemRows(mobile)
await pinFromRow(mobile, 0)
await pinFromRow(mobile, 1)
await pinFromRow(mobile, 2)
await pinFromRow(mobile, 3)
const mobileNotice = await noticeLocator(mobile)
await mobileNotice.waitFor({ state: 'visible', timeout: 10000 })
await mobileNotice.screenshot({ path: `${outDir}/transient-notice-mobile-393-limit.png` })
console.log('wrote', `${outDir}/transient-notice-mobile-393-limit.png`)

await browser.close()