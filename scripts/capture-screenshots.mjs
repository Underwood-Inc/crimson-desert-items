import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5173/'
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

async function snap(name, width, height, action) {
  await page.setViewportSize({ width, height })
  await ready()
  if (action) await action(page)
  await page.waitForTimeout(900)
  const path = `${outDir}/${name}`
  await page.screenshot({ path, fullPage: false })
  console.log('wrote', path)
}

async function snapElement(name, locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error(`No box for ${name}`)
  const path = `${outDir}/${name}`
  await page.screenshot({
    path,
    clip: {
      x: Math.max(0, box.x - 8),
      y: Math.max(0, box.y - 8),
      width: Math.min(box.width + 16, 120),
      height: Math.min(box.height + 16, 120),
    },
  })
  console.log('wrote', path)
}

async function clearSearch(page) {
  const search = page.locator('.search-input').first()
  await search.fill('')
  await page.waitForTimeout(400)
}

async function drillToAmaranth(page) {
  await clearSearch(page)
  await page.locator('.search-input').first().fill('amaranth')
  await page.waitForTimeout(1200)
  const materials = page.locator('.group-card').filter({ hasText: /^Materials$/ })
  if ((await materials.count()) > 0) {
    await materials.first().click()
    await page.waitForTimeout(1000)
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const amaranth = page.locator('[data-detail-trigger]').filter({ hasText: /^Amaranth$/ })
    if ((await amaranth.count()) > 0) {
      await amaranth.first().scrollIntoViewIfNeeded()
      return amaranth.first()
    }
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) break
    await card.click()
    await page.waitForTimeout(800)
  }
  throw new Error('Amaranth row not found')
}

async function openCrafting(page) {
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.locator('.craft-helper').waitFor({ timeout: 60000 })
  await page.getByRole('button', { name: 'Complete profit' }).click()
  await page.waitForTimeout(400)
}

async function scrollCraftHelper(page) {
  const helper = page.locator('.craft-helper')
  await helper.scrollIntoViewIfNeeded()
}

await ready()
await page.setViewportSize({ width: 1280, height: 900 })
await snapElement('search-icon-crop.png', page.locator('.search-icon').first())

await snap('tooltip-dedup-1280.png', 1280, 900, async (page) => {
  const row = await drillToAmaranth(page)
  await row.click()
  await row.click()
  await row.click()
  await page.waitForTimeout(600)
  const pins = page.getByRole('button', { name: 'Unpin tooltip' })
  const count = await pins.count()
  if (count !== 1) throw new Error(`Expected 1 pinned tooltip, saw ${count}`)
})

await snap('amaranth-tooltip-1280.png', 1280, 900, async (page) => {
  const row = await drillToAmaranth(page)
  await row.click()
  await page.waitForTimeout(800)
  const tip = page.getByRole('tooltip')
  await tip.getByText('Amaranth').waitFor()
  await tip.getByText(/Patrigio/i).waitFor()
  await tip.getByText(/1\.20|Secret Shop/i).waitFor()
})

for (const width of [1280, 1024, 880, 800, 720]) {
  await snap(`crafting-helper-${width}.png`, width, 900, async (page) => {
    await openCrafting(page)
    await scrollCraftHelper(page)
  })
}

await context.close()
await browser.close()