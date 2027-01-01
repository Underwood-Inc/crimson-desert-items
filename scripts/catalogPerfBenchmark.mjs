/**
 * Desktop perf samples: frame gaps and time-to-rows while typing.
 * Usage: node scripts/catalogPerfBenchmark.mjs [baseUrl] [label]
 */
import { chromium, devices } from 'playwright'

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:4173/'
const label = process.argv[3] ?? 'run'

const profiles = [
  { name: 'desktop-1280', context: { viewport: { width: 1280, height: 800 } } },
  { name: 'mobile-393', context: { ...devices['Pixel 5'], serviceWorkers: 'block' } },
]

async function measure(page, query) {
  await page.evaluate(() => {
    globalThis.__gaps = []
    let last = performance.now()
    const pump = (now) => {
      const gap = now - last
      if (gap > 16) globalThis.__gaps.push(gap)
      last = now
      globalThis.__pump = requestAnimationFrame(pump)
    }
    globalThis.__pump = requestAnimationFrame(pump)
  })
  const search = page.locator('#catalog-search')
  await search.waitFor({ state: 'visible', timeout: 30_000 })
  const started = performance.now()
  await search.click()
  await search.fill('')
  await search.pressSequentially(query, { delay: 25 })
  await page.waitForFunction(
    () => document.querySelectorAll('[data-detail-trigger]').length > 0,
    undefined,
    { timeout: 120_000 },
  )
  const settledMs = Math.round(performance.now() - started)
  await page.waitForTimeout(300)
  const gaps = await page.evaluate(() => {
    cancelAnimationFrame(globalThis.__pump)
    return globalThis.__gaps ?? []
  })
  const maxFrameGapMs = gaps.length ? Math.max(...gaps) : 0
  return { query, settledMs, maxFrameGapMs: Math.round(maxFrameGapMs) }
}

async function openCatalog(page) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180_000 })
  await page.waitForFunction(() => !document.body.innerText.includes('Opening SQLite database'), undefined, {
    timeout: 240_000,
  })
}

const browser = await chromium.launch({ headless: true })
const results = []
for (const profile of profiles) {
  const context = await browser.newContext({ ...profile.context, serviceWorkers: 'block' })
  const page = await context.newPage()
  if (profile.name.includes('mobile')) {
    await openCatalog(page)
    await page.getByRole('button', { name: /search/i }).click()
  } else {
    await openCatalog(page)
  }
  for (const query of ['s', 'sword']) {
    results.push({ label, profile: profile.name, ...(await measure(page, query)) })
  }
  await context.close()
}
await browser.close()
console.log(JSON.stringify(results, null, 2))