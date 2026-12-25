import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'
const outDir = '/opt/cursor/artifacts'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ serviceWorkers: 'block' })
let failed = false

async function ready(page, width, height) {
  await page.setViewportSize({ width, height })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
  await page.locator('.search-input').first().waitFor({ timeout: 120_000 })
  await page.locator('.item-row, .group-card').first().waitFor({ timeout: 120_000 })
}

async function assertNoHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  if (overflow.scrollWidth > overflow.innerWidth) {
    console.error(`${label}: horizontal overflow`, overflow)
    failed = true
  } else {
    console.log(`${label}: no horizontal overflow (${overflow.scrollWidth}/${overflow.innerWidth})`)
  }
}

async function assertDropdownAlignment(page, ariaLabel, screenshotName) {
  const trigger = page.getByRole('button', { name: ariaLabel, exact: true }).first()
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  const menu = page.locator('.portal-select-dropdown').last()
  await menu.waitFor({ state: 'visible', timeout: 10_000 })

  const metrics = await page.evaluate(() => {
    const openMenu = document.querySelector('.portal-select-dropdown')
    const triggers = [...document.querySelectorAll('.portal-select-trigger[aria-expanded="true"]')]
    const triggerEl = triggers[triggers.length - 1]
    if (!openMenu || !triggerEl) return null
    const menuRect = openMenu.getBoundingClientRect()
    const triggerRect = triggerEl.getBoundingClientRect()
    return {
      menuLeft: menuRect.left,
      menuTop: menuRect.top,
      triggerLeft: triggerRect.left,
      triggerBottom: triggerRect.bottom,
      viewportWidth: window.innerWidth,
    }
  })

  if (!metrics) {
    console.error(`${ariaLabel}: could not read menu/trigger rects`)
    failed = true
    return
  }

  const edgeDelta = Math.abs(metrics.menuLeft - metrics.triggerLeft)
  const below = metrics.menuTop >= metrics.triggerBottom - 2
  const clamped =
    metrics.menuLeft + 240 > metrics.viewportWidth - 8 &&
    Math.abs(metrics.menuLeft + 240 - (metrics.viewportWidth - 8)) <= 2

  if (edgeDelta > 2 && !clamped) {
    console.error(`${ariaLabel}: misaligned by ${edgeDelta}px`, metrics)
    failed = true
  } else if (!below) {
    console.error(`${ariaLabel}: menu not below trigger`, metrics)
    failed = true
  } else {
    console.log(`${ariaLabel}: aligned (delta=${edgeDelta.toFixed(2)}px)`)
  }

  if (screenshotName) {
    const path = `${outDir}/${screenshotName}`
    await page.screenshot({ path, fullPage: false })
    console.log('wrote', path)
  }

  await page.mouse.click(4, 4)
  await menu.waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {})
  await page.waitForTimeout(250)
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
]) {
  const page = await context.newPage()
  await page.setViewportSize({ width: size.width, height: size.height })
  await ready(page, size.width, size.height)
  await assertNoHorizontalOverflow(page, `${size.width}px idle`)

  const shotCategory = size.width === 1280
  await assertDropdownAlignment(
    page,
    'Category',
    shotCategory ? 'category-dropdown-aligned.png' : undefined,
  )
  await assertDropdownAlignment(page, 'Rarity')
  await assertDropdownAlignment(
    page,
    'Metric',
    shotCategory ? 'metric-dropdown-aligned.png' : undefined,
  )

  await page.close()
}

await browser.close()
if (failed) process.exit(1)
console.log('verify-filter-dropdown-alignment: ok')