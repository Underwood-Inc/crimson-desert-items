/**
 * Visual regression guards for CSS-module migration (computed styles + layout).
 * Usage: PREVIEW_URL=http://127.0.0.1:4173/ node scripts/verify-scss-ui.mjs
 */
import { chromium } from 'playwright'

const baseUrl =
  process.env.PREVIEW_URL ?? process.env.APP_URL ?? 'http://127.0.0.1:5173/'
const BAD_BG = new Set(['rgb(239, 239, 239)', 'rgb(255, 255, 255)'])

let failed = false

function fail(message, detail) {
  console.error('FAIL:', message, detail ?? '')
  failed = true
}

function sel(fragment) {
  return `[class*="${fragment}"]`
}

async function waitForCatalog(page, { expectSearch = false } = {}) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 180_000 })
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 180_000 })
  if (expectSearch) {
    await page.locator('#catalog-search, [class*="search-input"]').first().waitFor({ timeout: 120_000 })
  }
  await page.waitForTimeout(2000)
}

async function ensureItemTable(page) {
  const row = page.locator(sel('item-row')).first()
  const search = page.locator('#catalog-search, [class*="search-input"]').first()
  if (await search.isVisible().catch(() => false)) {
    await search.fill('sword')
    await page.waitForTimeout(2000)
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    if ((await row.count()) > 0 && (await row.isVisible().catch(() => false))) return
    const card = page
      .locator('button')
      .filter({ hasText: /items$/i })
      .first()
    if ((await card.count()) > 0) {
      await card.click({ force: true })
      await page.waitForTimeout(700)
      continue
    }
    const group = page.locator(sel('group-card')).first()
    if ((await group.count()) > 0) {
      await group.click({ force: true })
      await page.waitForTimeout(600)
    }
  }
  await row.waitFor({ state: 'visible', timeout: 90_000 })
}

async function assertInstantSearch(page) {
  const search = page.locator('#catalog-search, [class*="search-input"]').first()
  if (!(await search.isVisible().catch(() => false))) {
    console.log('search typing: skipped (search not on this viewport)')
    return
  }
  await search.fill('')
  await page.waitForTimeout(150)
  await search.click()
  const text = 'rapidxy'
  const before = Date.now()
  await page.keyboard.type(text, { delay: 25 })
  const elapsed = Date.now() - before
  const value = await search.inputValue()
  if (value !== text) fail('search draft lost characters', { expected: text, value })
  else if (elapsed > text.length * 25 + 900) fail('search typing blocked', { elapsed })
  else console.log('instant search typing ok', { elapsed, value })
  await search.fill('sword')
  await page.waitForTimeout(2000)
}

async function assertNoNativeChrome(page, scopeLabel) {
  const bad = await page.evaluate(
    ({ scopeSelectors, badBg }) => {
      const roots = scopeSelectors.flatMap((s) => [...document.querySelectorAll(s)])
      const targets = []
      const shell = document.querySelector('[class*="app-shell"]')
      if (shell) targets.push(...shell.querySelectorAll('button, input, select, textarea'))
      for (const root of roots.length ? roots : []) {
        targets.push(...root.querySelectorAll('button, input'))
      }
      const hits = []
      for (const el of targets) {
        const bg = getComputedStyle(el).backgroundColor
        if (badBg.includes(bg)) {
          hits.push({
            tag: el.tagName,
            label: el.getAttribute('aria-label') ?? el.textContent?.slice(0, 40) ?? '',
            bg,
          })
        }
      }
      return hits
    },
    {
      scopeSelectors: [sel('toolbar'), sel('drill-bar'), sel('list-header'), '.app-shell'],
      badBg: [...BAD_BG],
    },
  )
  if (bad.length > 0) {
    fail(`${scopeLabel}: native-looking button/input backgrounds`, bad.slice(0, 8))
  } else {
    console.log(`${scopeLabel}: no white/gray native chrome on buttons/inputs`)
  }
}

async function assertCatalogGrid(page) {
  const layout = await page.evaluate(({ rowSel, headerSel }) => {
    const row = document.querySelector(rowSel)
    const header = document.querySelector(headerSel)
    if (!row || !header) return { ok: false, reason: 'missing row or header' }
    const rowStyle = getComputedStyle(row)
    const headers = [...header.querySelectorAll('[class*="resizable-header-cell"]')]
    const dataCells = [...row.children].slice(1)
    const icon =
      row.querySelector('[class*="item-icon"]') ?? row.querySelector('[class*="icon-fallback"][class*="item-icon"]')
    const iconBox = icon?.getBoundingClientRect()
    const spacer = header.querySelector('[aria-hidden="true"]')
    const spacerBox = spacer?.getBoundingClientRect()
    const misaligned = []
    if (spacerBox && iconBox && Math.abs(spacerBox.left - iconBox.left) > 2) {
      misaligned.push({ col: 'icon', headerLeft: spacerBox.left, cellLeft: iconBox.left })
    }
    const minLen = Math.min(headers.length, dataCells.length)
    for (let i = 0; i < minLen; i++) {
      const hb = headers[i].getBoundingClientRect()
      const cb = dataCells[i].getBoundingClientRect()
      if (Math.abs(hb.left - cb.left) > 2 || Math.abs(hb.width - cb.width) > 2) {
        misaligned.push({ i, headerLeft: hb.left, cellLeft: cb.left, headerW: hb.width, cellW: cb.width })
      }
    }
    return {
      ok:
        rowStyle.display === 'grid' &&
        iconBox != null &&
        iconBox.x < 100 &&
        misaligned.length === 0,
      display: rowStyle.display,
      iconX: iconBox?.x,
      misaligned: misaligned.slice(0, 5),
    }
  }, { rowSel: sel('item-row'), headerSel: sel('list-header') })

  if (!layout.ok) fail('catalog table grid alignment', layout)
  else console.log('catalog grid ok', { display: layout.display, iconX: layout.iconX })
}

async function assertFooter(page) {
  const footer = await page.evaluate(({ footerSel, hintSel }) => {
    const foot = document.querySelector(footerSel)
    const hint = document.querySelector(hintSel)
    if (!foot || !hint) return { ok: false, reason: 'missing footer' }
    const footStyle = getComputedStyle(foot)
    const hintStyle = getComputedStyle(hint)
    const countSpan = foot.querySelector(':scope > span:first-child')
    const countOnly = countSpan?.textContent?.trim() ?? ''
    const visibleText = [...foot.children]
      .filter((el) => getComputedStyle(el).display !== 'none')
      .map((el) => el.textContent ?? '')
      .join('|')
    const smashed = /^Showing\s+[\d,]+\s+of\s+[\d,]+Hover/i.test(visibleText)
    const mobileHint = hintStyle.display !== 'none'
    const hintBox = mobileHint ? hint.getBoundingClientRect() : null
    const countBox = countSpan?.getBoundingClientRect()
    const separated =
      !mobileHint ||
      (hintBox && countBox && hintBox.top >= countBox.bottom - 1 && hintBox.width > 0)
    return {
      ok: footStyle.display.includes('flex') && !smashed && separated && countOnly.startsWith('Showing '),
      display: footStyle.display,
      smashed,
      mobileHint,
      countOnly: countOnly.slice(0, 60),
    }
  }, { footerSel: sel('list-footer'), hintSel: sel('list-footer-hint') })

  if (!footer.ok) fail('list footer layout', footer)
  else console.log('footer layout ok', footer)
}

async function assertColumnResize(page) {
  const cellSel = `${sel('list-header')} [class*="resizable-header-cell"]`
  const cell = page.locator(cellSel).first()
  await cell.scrollIntoViewIfNeeded()
  const box = await cell.boundingBox()
  if (!box) {
    fail('resize: header cell missing')
    return
  }
  const before = await page.evaluate(
    (headerSel) => document.querySelector(headerSel)?.querySelector('[class*="resizable-header-cell"]')?.getBoundingClientRect().width,
    sel('list-header'),
  )
  const startX = box.x + box.width - 4
  const startY = box.y + box.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + 100, startY, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(400)
  const after = await page.evaluate(
    (headerSel) => document.querySelector(headerSel)?.querySelector('[class*="resizable-header-cell"]')?.getBoundingClientRect().width,
    sel('list-header'),
  )
  if (after == null || before == null || after < before + 80) {
    fail('column resize did not widen', { before, after })
  } else {
    console.log('column resize ok', { before, after })
  }
  await page.locator(sel('item-row')).first().hover()
  await page.waitForTimeout(500)
  const afterHover = await page.evaluate(
    (headerSel) => document.querySelector(headerSel)?.querySelector('[class*="resizable-header-cell"]')?.getBoundingClientRect().width,
    sel('list-header'),
  )
  if (afterHover != null && Math.abs(afterHover - after) > 2) {
    fail('column width snapped back after hover', { after, afterHover })
  }
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

await waitForCatalog(page, { expectSearch: true })
await ensureItemTable(page)
await assertNoNativeChrome(page, 'desktop catalog')
await assertCatalogGrid(page)
await assertFooter(page)
await assertInstantSearch(page)
await assertColumnResize(page)

const mobile = await browser.newPage({ viewport: { width: 393, height: 852 } })
await waitForCatalog(mobile, { expectSearch: false })
await assertNoNativeChrome(mobile, 'mobile')

await browser.close()

if (failed) process.exit(1)
console.log('scss UI verification passed')