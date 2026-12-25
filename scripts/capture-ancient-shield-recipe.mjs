import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const ARTIFACTS = '/opt/cursor/artifacts'
const ITEM_TITLE = 'Ancient Shield'

await mkdir(ARTIFACTS, { recursive: true })

const browser = await chromium.launch({ headless: true })

async function ready(page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180_000 })
  await page.locator('[class*="search-input"], input[type="search"], #catalog-search').first().waitFor({
    timeout: 180_000,
  })
  await page.waitForTimeout(2500)
}

async function applyAncientShieldSearch(page) {
  let search = page.locator('[class*="search-input"], input[type="search"]').first()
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
    const row = page.locator('[class*="item-row"]').filter({ hasText: ITEM_TITLE }).first()
    if ((await row.count()) > 0) return row
    const card = page.locator('[class*="group-card"]').first()
    if ((await card.count()) === 0) break
    await card.click({ force: true })
    await page.waitForTimeout(800)
  }
  throw new Error(`Could not find row for ${ITEM_TITLE}`)
}

async function pinAncientShield(page) {
  const row = await openAncientShieldRow(page)
  await row.waitFor({ timeout: 60000 })
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'Unpin tooltip' }).last().waitFor({ timeout: 30_000 })
}

function pinnedTooltip(page) {
  return page
    .locator('[class*="tooltip-layer"]')
    .filter({ has: page.getByRole('heading', { name: ITEM_TITLE, exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) })
    .last()
}

async function scrollCraftingIntoView(page, tip) {
  const scroll = tip.locator('[class*="tooltip-scroll"]')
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
    const list = el.querySelector('[class*="recipe-ingredient-list"]')
    const body =
      el.querySelector('[class*="tooltip-scroll"]') ??
      el.querySelector('[class*="tooltip-body"]') ??
      el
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
  await tip.locator('[class*="recipe-ingredient-list"]').waitFor({ timeout: 15000 })
  await tip.getByText('Abyss Cell').waitFor()
  await scrollCraftingIntoView(page, tip)
  if (expandAlts) {
    await tip.locator('[class*="recipe-ingredient-alts"] summary').first().click()
    await tip.locator('[class*="recipe-alternative-list"] li').first().waitFor({ timeout: 10000 })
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