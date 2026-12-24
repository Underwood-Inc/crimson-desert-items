/**
 * Summarize network activity for a catalog page load (shell, sqlite, wasm, icons).
 * Usage: node scripts/measure-load.mjs [url]
 * Env: MEASURE_LABEL — printed in summary title
 *      MEASURE_BLOCK_SW=1 — block service workers (isolates page network from SW install)
 *      MEASURE_WAIT_MS — extra wait after load (default 8000)
 */
import { chromium } from 'playwright'

const targetUrl = process.argv[2] ?? 'https://underwood-inc.github.io/crimson-desert-items/'
const label = process.env.MEASURE_LABEL ?? targetUrl
const blockSw = process.env.MEASURE_BLOCK_SW === '1'
const waitMs = Number(process.env.MEASURE_WAIT_MS ?? '8000')

const requests = []

function bucket(url) {
  const path = new URL(url).pathname
  if (path.includes('.sqlite')) return 'sqlite-db'
  if (path.includes('sqlite-wasm') || path.endsWith('.wasm')) return 'sqlite-wasm'
  if (path.includes('/icons/') && path.endsWith('.webp')) return 'icon-webp'
  if (path.includes('/icons/')) return 'icon-other'
  if (path.endsWith('.js') || path.includes('.js?')) return 'js'
  if (path.endsWith('.css')) return 'css'
  if (path.match(/\.(woff2?|ttf|otf)$/i)) return 'font'
  if (path.endsWith('sw.js')) return 'service-worker'
  return 'other'
}

const browser = await chromium.launch()
const context = await browser.newContext({
  serviceWorkers: blockSw ? 'block' : 'allow',
})
const page = await context.newPage({ viewport: { width: 1400, height: 900 } })

page.on('request', (req) => {
  requests.push({ url: req.url(), resourceType: req.resourceType() })
})

const swEvents = []
if (!blockSw) {
  page.on('console', (msg) => {
    const text = msg.text()
    if (text.includes('[sw]') || text.includes('service worker')) swEvents.push(text)
  })
}

const t0 = Date.now()
await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 120000 })
await page.locator('.search-input').first().waitFor({ timeout: 120000 }).catch(() => {})

// Initial view shows group cards (many icons in DOM). Table search uses virtualized rows.
const scenario = process.env.MEASURE_SCENARIO ?? 'default'
if (scenario === 'group-grid') {
  await page.getByRole('button', { name: 'Browse groups' }).click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(1200)
} else if (scenario === 'crafting') {
  await page.getByRole('button', { name: 'Crafting helper' }).click({ timeout: 5000 })
  await page.waitForTimeout(2000)
}

await page.waitForTimeout(waitMs)

if (process.env.MEASURE_RELOAD === '1') {
  const tReload = Date.now()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.search-input').first().waitFor({ timeout: 120000 }).catch(() => {})
  if (scenario === 'crafting') {
    await page.getByRole('button', { name: 'Crafting helper' }).click({ timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(2000)
  }
  await page.waitForTimeout(waitMs)
  console.error(`reload phase ms: ${Date.now() - tReload}`)
}

const durationMs = Date.now() - t0

const byBucket = new Map()
let transferHint = 0
for (const r of requests) {
  const b = bucket(r.url)
  byBucket.set(b, (byBucket.get(b) ?? 0) + 1)
}

const responses = await page.evaluate(async () => {
  const entries = performance.getEntriesByType('resource')
  const sums = {}
  for (const e of entries) {
    const name = e.name
    let b = 'other'
    if (name.includes('.sqlite')) b = 'sqlite-db'
    else if (name.includes('.wasm')) b = 'sqlite-wasm'
    else if (name.includes('/icons/') && name.endsWith('.webp')) b = 'icon-webp'
    else if (name.endsWith('.js')) b = 'js'
    else if (name.endsWith('.css')) b = 'css'
    else if (name.endsWith('sw.js')) b = 'service-worker'
    sums[b] = (sums[b] ?? 0) + (e.transferSize || 0)
  }
  return sums
})

let swState = 'n/a (blocked)'
if (!blockSw) {
  swState = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) return 'no registration'
    if (reg.installing) return 'installing'
    if (reg.waiting) return 'waiting'
    if (reg.active) return `active (${reg.active.state})`
    return 'unknown'
  })
}

const lazyAttrs = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('img')]
  const lazy = imgs.filter((i) => i.loading === 'lazy').length
  const eager = imgs.filter((i) => i.loading === 'eager').length
  const defaultLoad = imgs.length - lazy - eager
  return { total: imgs.length, lazy, eager, defaultLoad }
})

await browser.close()

const summary = {
  label,
  blockSw,
  durationMs,
  requestCount: requests.length,
  requestsByBucket: Object.fromEntries([...byBucket.entries()].sort()),
  transferBytesByBucket: responses,
  swState,
  swConsole: swEvents.slice(0, 20),
  domImages: lazyAttrs,
}

console.log(JSON.stringify(summary, null, 2))