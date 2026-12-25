import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const ARTIFACTS = '/opt/cursor/artifacts'
const ITEM_TITLE = 'Ancient Shield'

await mkdir(ARTIFACTS, { recursive: true })

const browser = await chromium.launch({ headless: true })

async function ready(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 180000 })
  await page.locator('.search-input').first().waitFor({ timeout: 180000 })
  await page.getByText(/\d[\d,]* items/).first().waitFor({ timeout: 180000 })
}

async function applyAncientShieldSearch(page) {
  let search = page.locator('.search-input').first()
  if ((await search.count()) === 0) {
    await page.getByRole('button', { name: 'Search & filters' }).click()
    await page.waitForTimeout(400)
    search = page.locator('.search-input').first()
  }
  await search.fill('')
  await page.waitForTimeout(300)
  await search.fill(`"${ITEM_TITLE}"`)
  await page.waitForTimeout(1500)
  const closeSheet = page.locator('.side-sheet-close')
  if ((await closeSheet.count()) > 0) {
    await closeSheet.click()
    await page.waitForTimeout(600)
  } else {
    await page.waitForTimeout(700)
  }
}

async function openAncientShieldRow(page) {
  await applyAncientShieldSearch(page)
  for (let depth = 0; depth < 8; depth += 1) {
    const row = page.locator('.item-row').filter({ hasText: ITEM_TITLE }).first()
    if ((await row.count()) > 0) return row
    const card = page.locator('.group-card').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(800)
  }
  return page.locator('.item-row').filter({ hasText: ITEM_TITLE }).first()
}

async function pinAncientShield(page) {
  const row = await openAncientShieldRow(page)
  await row.waitFor({ timeout: 60000 })
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await page.waitForTimeout(1200)
  const pin = page.getByRole('button', { name: 'Pin tooltip' }).last()
  if ((await pin.count()) > 0) await pin.click()
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 15000 })
}

function pinnedTooltip(page) {
  return page
    .locator('.tooltip-layer')
    .filter({ has: page.getByRole('heading', { name: ITEM_TITLE, exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
    .last()
}

async function scrollCraftingIntoView(page, tip) {
  const scroll = tip.locator('.tooltip-scroll')
  if ((await scroll.count()) === 0) return
  await scroll.evaluate((element) => {
    const heading = [...element.querySelectorAll('h3')].find(
      (node) => node.textContent?.trim() === 'Crafting Recipes',
    )
    heading?.scrollIntoView({ block: 'start' })
  })
  await page.waitForTimeout(300)
}

async function assertNoRecipeOverflow(tip) {
  const overflow = await tip.evaluate((el) => {
    const list = el.querySelector('.recipe-ingredient-list')
    const body = el.querySelector('.tooltip-scroll') ?? el.querySelector('.tooltip-body') ?? el
    return {
      listScrollWidth: list?.scrollWidth ?? 0,
      listClientWidth: list?.clientWidth ?? 0,
      bodyScrollWidth: body.scrollWidth,
      bodyClientWidth: body.clientWidth,
    }
  })
  if (overflow.listScrollWidth > overflow.listClientWidth + 2) {
    throw new Error(`Horizontal overflow in recipe list: ${JSON.stringify(overflow)}`)
  }
  if (overflow.bodyScrollWidth > overflow.bodyClientWidth + 2) {
    throw new Error(`Horizontal overflow in tooltip body: ${JSON.stringify(overflow)}`)
  }
}

async function captureViewport(viewport, screenshotName, expandAlts) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' })
  const page = await context.newPage()
  await ready(page)
  await pinAncientShield(page)
  const tip = pinnedTooltip(page)
  await tip.waitFor({ state: 'visible', timeout: 30000 })
  await tip.locator('.recipe-ingredient-list').waitFor({ timeout: 15000 })
  await tip.getByText('Abyss Cell').waitFor()
  await scrollCraftingIntoView(page, tip)
  if (expandAlts) {
    await tip.locator('.recipe-ingredient-alts summary').first().click()
    await tip.locator('.recipe-alternative-list li').first().waitFor({ timeout: 10000 })
  }
  await assertNoRecipeOverflow(tip)
  await page.waitForTimeout(400)
  await tip.screenshot({ path: `${ARTIFACTS}/${screenshotName}` })
  console.log('wrote', screenshotName)
  await context.close()
}

await captureViewport({ width: 1280, height: 800 }, 'ancient-shield-recipe-desktop.png', false)
await captureViewport({ width: 1280, height: 800 }, 'ancient-shield-recipe-expanded.png', true)
await captureViewport({ width: 393, height: 852 }, 'ancient-shield-recipe-mobile-393.png', false)

await browser.close()