import { chromium } from 'playwright'
import { execSync, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const artifacts = '/opt/cursor/artifacts'
const SEARCH_DEBOUNCE_MS = 300
const previewPort = process.env.PREVIEW_PORT ?? '4199'
const baseUrl = process.env.APP_URL ?? `http://127.0.0.1:${previewPort}/`
const managedPreview = !process.env.APP_URL

async function waitForServer(url, timeoutMs = 90_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // retry
    }
    await delay(500)
  }
  throw new Error(`Server did not become ready at ${url}`)
}

async function typeWithCadence(page, selector, text, gapMs) {
  await page.click(selector)
  const samples = []
  for (const char of text) {
    const started = performance.now()
    await page.keyboard.type(char, { delay: 0 })
    const afterType = performance.now()
    const value = await page.inputValue(selector)
    samples.push({
      char,
      inputRoundTripMs: Number((afterType - started).toFixed(2)),
      valueLen: value.length,
    })
    if (gapMs > 0) await delay(gapMs)
  }
  const finalValue = await page.inputValue(selector)
  return { samples, finalValue, maxRoundTripMs: Math.max(...samples.map((s) => s.inputRoundTripMs)) }
}

async function measureSearchCommit(page, selector, text) {
  await page.fill(selector, '')
  await page.click(selector)
  const started = performance.now()
  await page.keyboard.type(text, { delay: 35 })
  await page.waitForTimeout(SEARCH_DEBOUNCE_MS + 120)
  const afterDebounce = performance.now()
  return Number((afterDebounce - started - text.length * 35).toFixed(2))
}

async function measureSqliteCommitInPage(page, queries) {
  return page.evaluate(async (searchQueries) => {
    const dbUrl = new URL('data/crimson-desert-items.sqlite', document.baseURI).href
    const openModule = await import('/src/plugs/sqlite/openSqlite.ts')
    const { loadCatalog } = await import('/src/recipes/loadCatalog.ts')
    const { buildCatalogFacetContext } = await import('/src/recipes/buildCatalogFacets.ts')
    const { DEFAULT_QUERY } = await import('/src/molecules/catalog/queryItems.ts')
    const catalog = await openModule.openItemCatalog('')
    const bootstrap = loadCatalog(catalog)
    const timings = {}
    for (const search of searchQueries) {
      const query = { ...DEFAULT_QUERY, search }
      const t0 = performance.now()
      buildCatalogFacetContext({
        catalog: bootstrap.catalog,
        query,
        searchText: search,
        categories: bootstrap.categories,
        subcategories: bootstrap.catalog.listSubcategories(query.category),
        allSubcategories: bootstrap.allSubcategories,
        metrics: bootstrap.metrics,
        characters: bootstrap.characters,
        categoryImages: bootstrap.categoryImages,
        categoryImageUrl: () => null,
      })
      timings[search] = Number((performance.now() - t0).toFixed(2))
    }
    return timings
  }, queries)
}

const errors = []
const benchmark = {
  debounceMs: SEARCH_DEBOUNCE_MS,
  cadence: {},
  sqliteFacetBundleMs: {},
  notes: [],
}

let preview = null
if (managedPreview) {
  try {
    execSync(`pkill -f "vite preview.*--port ${previewPort}" || true`, { shell: true, stdio: 'ignore' })
    execSync(`fuser -k ${previewPort}/tcp`, { stdio: 'ignore' })
  } catch {
    // port already free
  }
  await delay(1200)
  preview = spawn(
    'pnpm',
    ['preview', '--host', '127.0.0.1', '--port', previewPort, '--strictPort', '--bypass-lock'],
    {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  })
  preview.on('error', (error) => errors.push(error))
}

try {
  if (managedPreview) {
    let previewFailed = false
    preview?.on('exit', (code) => {
      if (code !== 0 && code !== null) previewFailed = true
    })
    await waitForServer(baseUrl)
    if (previewFailed) {
      throw new Error(`Preview exited before tests (port ${previewPort}).`)
    }
  } else {
    await waitForServer(baseUrl)
  }
  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
  })
  const desktop = await context.newPage()
  desktop.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (text.includes('404')) return
    errors.push(new Error(`console: ${text}`))
  })
  desktop.on('pageerror', (error) => errors.push(error))

  await desktop.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await desktop.waitForSelector('#catalog-search', { timeout: 180_000 })

  let renderPings = 0
  await desktop.exposeFunction('__pingCatalogRender', () => {
    renderPings += 1
  })
  await desktop.evaluate(() => {
    const table = document.querySelector('.list-scroll')
    const input = document.querySelector('#catalog-search')
    if (!table || !input) return
    let typing = false
    input.addEventListener('input', () => {
      typing = true
    })
    const observer = new MutationObserver(() => {
      if (typing) window.__pingCatalogRender?.()
    })
    observer.observe(table, { childList: true, subtree: true })
    input.addEventListener('blur', () => {
      typing = false
    })
    input.addEventListener('focus', () => {
      typing = true
    })
  })

  renderPings = 0
  const rapid = await typeWithCadence(desktop, '#catalog-search', 'sword', 25)
  if (rapid.finalValue !== 'sword') {
    throw new Error(`Rapid typing dropped characters: expected sword, got ${rapid.finalValue}`)
  }
  if (renderPings > 0) {
    errors.push(
      new Error(
        `Catalog table mutated ${renderPings} times during rapid typing (expected 0 before debounce)`,
      ),
    )
  }
  benchmark.cadence.rapid25ms = rapid

  await desktop.fill('#catalog-search', '')
  renderPings = 0
  const human120 = await typeWithCadence(desktop, '#catalog-search', 'shield', 120)
  if (human120.finalValue !== 'shield') {
    throw new Error(`Human cadence typing dropped characters at 120ms gap`)
  }
  benchmark.cadence.human120ms = human120

  await desktop.fill('#catalog-search', '')
  const human220 = await typeWithCadence(desktop, '#catalog-search', 'sw', 220)
  benchmark.cadence.human220ms = human220

  await desktop.fill('#catalog-search', 'magic scythe')
  await desktop.waitForTimeout(SEARCH_DEBOUNCE_MS + 150)
  await desktop.getByText('Magic Scythe', { exact: true }).first().waitFor({ timeout: 20_000 })

  try {
    benchmark.sqliteFacetBundleMs = await measureSqliteCommitInPage(desktop, [
      's',
      'sw',
      'sword',
      'magic scythe',
    ])
  } catch (cause) {
    benchmark.notes.push(`Skipped in-page SQLite profile: ${cause instanceof Error ? cause.message : String(cause)}`)
  }

  await desktop.screenshot({ path: `${artifacts}/search-fixed-desktop.png`, fullPage: true })
  await context.close()

  const mobileContext = await browser.newContext({
    viewport: { width: 393, height: 852 },
    serviceWorkers: 'block',
  })
  const mobile = await mobileContext.newPage()
  mobile.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (text.includes('404')) return
    errors.push(new Error(`mobile console: ${text}`))
  })
  mobile.on('pageerror', (error) => errors.push(error))
  await mobile.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await mobile.waitForFunction(
    () => !document.body?.textContent?.includes('Opening SQLite'),
    undefined,
    { timeout: 180_000 },
  )
  await mobile.getByRole('button', { name: /search & filters/i }).click()
  await mobile.waitForSelector('#catalog-search')
  const mobileType = await typeWithCadence(mobile, '#catalog-search', 'shield', 120)
  if (mobileType.finalValue !== 'shield') throw new Error('Mobile typing dropped characters')
  benchmark.cadence.mobile120ms = mobileType
  await mobile.waitForTimeout(SEARCH_DEBOUNCE_MS + 150)
  await mobile.locator('button[class*="side-sheet-close"]').click()
  await mobile.screenshot({ path: `${artifacts}/search-fixed-mobile.png`, fullPage: true })

  await mobile.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await mobile.getByRole('button', { name: /^crafting helper$/i }).click()
  const craftSearchOpen = mobile.getByRole('button', { name: /search recipes/i })
  if (await craftSearchOpen.count()) {
    await craftSearchOpen.click()
  }
  await mobile.waitForSelector('#crafting-search', { state: 'visible', timeout: 30_000 })
  const craftType = await typeWithCadence(mobile, '#crafting-search', 'iron', 120)
  if (craftType.finalValue !== 'iron') throw new Error('Craft search dropped characters')
  await mobile.waitForTimeout(SEARCH_DEBOUNCE_MS + 150)
  await mobile.waitForFunction(
    () =>
      [...document.querySelectorAll('.craft-row, [role="listitem"]')].some((row) =>
        row.textContent?.toLowerCase().includes('iron'),
      ),
    undefined,
    { timeout: 15_000 },
  )

  await browser.close()

  writeFileSync(`${artifacts}/search-benchmark.json`, `${JSON.stringify(benchmark, null, 2)}\n`)

  if (errors.length > 0) {
    console.error(errors)
    process.exitCode = 1
  } else {
    const serverNote = managedPreview ? `preview on :${previewPort}` : baseUrl
    console.log(`Search verification passed (${serverNote}).`)
    console.log(JSON.stringify(benchmark, null, 2))
  }
} finally {
  preview?.kill('SIGTERM')
}