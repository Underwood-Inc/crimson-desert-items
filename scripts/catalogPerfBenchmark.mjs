/**
 * Catalog perf harness: frame gaps + long tasks while typing (production worker path).
 * Usage: node scripts/catalogPerfBenchmark.mjs [baseUrl] [label]
 */
import { chromium, devices } from 'playwright'

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:4173/'
const label = process.argv[3] ?? 'branch'

const profiles = [
  {
    name: 'desktop-1280',
    cpuThrottle: 1,
    context: { viewport: { width: 1280, height: 800 } },
  },
  {
    name: 'mobile-393',
    cpuThrottle: 4,
    context: { ...devices['Pixel 5'], serviceWorkers: 'block', viewport: { width: 393, height: 852 } },
  },
]

async function installObservers(page) {
  await page.evaluate(() => {
    const gaps = []
    let last = performance.now()
    const pump = (now) => {
      const gap = now - last
      if (gap > 16) gaps.push(gap)
      last = now
      globalThis.__gapPump = requestAnimationFrame(pump)
    }
    globalThis.__gaps = gaps
    globalThis.__gapPump = requestAnimationFrame(pump)
    globalThis.__longTasks = []
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          globalThis.__longTasks.push(entry.duration)
        }
      }).observe({ type: 'longtask', buffered: false })
    } catch {
      /* longtask not supported in this Chromium build */
    }
  })
}

async function readObservers(page) {
  return page.evaluate(() => {
    cancelAnimationFrame(globalThis.__gapPump)
    const gaps = globalThis.__gaps ?? []
    const longTasks = globalThis.__longTasks ?? []
    return {
      maxFrameGapMs: gaps.length ? Math.max(...gaps) : 0,
      maxLongTaskMs: longTasks.length ? Math.max(...longTasks) : 0,
      longTaskCountOver200Ms: longTasks.filter((d) => d > 200).length,
    }
  })
}

async function openCatalog(page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180_000 })
  await page.waitForFunction(() => !document.body.innerText.includes('Opening SQLite database'), undefined, {
    timeout: 240_000,
  })
  const search = page.locator('#catalog-search')
  if (!(await search.isVisible())) {
    await page.getByRole('button', { name: 'Search & filters' }).click()
  }
  await search.waitFor({ state: 'visible', timeout: 60_000 })
}

async function measureTyping(page, query) {
  await installObservers(page)
  const search = page.locator('#catalog-search')
  const t0 = performance.now()
  await search.click()
  await search.fill('')
  await search.pressSequentially(query, { delay: 25 })
  await page.waitForFunction(
    () =>
      document.querySelectorAll('[data-detail-trigger]').length > 0 &&
      document.querySelector('[class*="group-card"]') == null,
    undefined,
    { timeout: 120_000 },
  )
  const settledMs = Math.round(performance.now() - t0)
  await page.waitForTimeout(400)
  const obs = await readObservers(page)
  return { query, settledMs, ...obs }
}

async function measureFirstLoad(page) {
  const t0 = performance.now()
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180_000 })
  await page.locator('[class*="group-card"]').first().waitFor({ timeout: 120_000 })
  return { firstLoadMs: Math.round(performance.now() - t0) }
}

const browser = await chromium.launch({ headless: true })
const results = []
for (const profile of profiles) {
  const context = await browser.newContext({ ...profile.context, serviceWorkers: 'block' })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuThrottle })

  results.push({ label, profile: profile.name, scenario: 'first-load', ...(await measureFirstLoad(page)) })
  await openCatalog(page)
  for (const query of ['s', 'sword']) {
    const row = await measureTyping(page, query)
    results.push({ label, profile: profile.name, scenario: `type-${query}`, ...row })
  }
  await context.close()
}
await browser.close()
console.log(JSON.stringify(results, null, 2))