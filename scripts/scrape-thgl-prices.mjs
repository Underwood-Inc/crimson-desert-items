import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright'
import { parseThglItemPage } from './thgl-parse.mjs'

const INDEX_PATH = new URL('../data/scraped/thgl-item-index.json', import.meta.url).pathname
const OUT_PATH = new URL('../data/scraped/thgl-prices.jsonl', import.meta.url).pathname
const TARGET_NAMES_PATH = new URL('../data/scraped/scrape-target-names.json', import.meta.url).pathname
const BASE = 'https://crimsondesert.th.gl'

const concurrency = Number(process.env.THGL_CONCURRENCY ?? '4')
const limit = Number(process.env.THGL_LIMIT ?? '0')

mkdirSync(dirname(OUT_PATH), { recursive: true })

const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8'))
const targets = new Set(JSON.parse(readFileSync(TARGET_NAMES_PATH, 'utf8')).map((n) => n.toLowerCase()))

/** @type {Map<string, { name: string, href: string, category: string }>} */
const nameToEntry = new Map()
for (const entry of index) {
  const key = entry.name.toLowerCase()
  const existing = nameToEntry.get(key)
  if (!existing) nameToEntry.set(key, entry)
}

const hrefs = []
for (const name of targets) {
  const entry = nameToEntry.get(name)
  if (entry) hrefs.push(entry)
}

const seenHref = new Set()
const queue = []
for (const entry of hrefs) {
  if (seenHref.has(entry.href)) continue
  seenHref.add(entry.href)
  queue.push(entry)
}

const done = existsSync(OUT_PATH)
  ? new Set(
      readFileSync(OUT_PATH, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line).href),
    )
  : new Set()

const pending = queue.filter((e) => !done.has(e.href))
const work = limit > 0 ? pending.slice(0, limit) : pending

console.error(`Scraping ${work.length} pages (${done.size} already in jsonl)`)

const browser = await chromium.launch({ headless: true })

async function scrapeEntry(context, entry) {
  const page = await context.newPage()
  try {
    await page.goto(`${BASE}${entry.href}`, { waitUntil: 'domcontentloaded', timeout: 90_000 })
    await page.waitForTimeout(1200)
    const h1 = (await page.locator('h1').first().textContent())?.trim() ?? ''
    const name = h1 && h1 !== '429' ? h1 : entry.name
    const bodyText = await page.locator('body').innerText()
    const vendorLinkTexts = await page.locator('a[href*="/db/vendors/"]').evaluateAll((els) =>
      els.map((a) => ({
        href: a.getAttribute('href') ?? '',
        text: a.textContent ?? '',
      })),
    )
    const parsed = parseThglItemPage({
      name,
      href: entry.href,
      category: entry.category,
      bodyText,
      vendorLinkTexts,
    })
    if (parsed.name === '429' || /^429$/.test(parsed.name) || bodyText.includes('Too Many Requests')) {
      return null
    }
    if (!parsed.priceCopper && parsed.vendors.length === 0) {
      return null
    }
    return parsed
  } finally {
    await page.close()
  }
}

const context = await browser.newContext({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
})

let completed = 0
for (let i = 0; i < work.length; i += concurrency) {
  const batch = work.slice(i, i + concurrency)
  const results = await Promise.all(batch.map((entry) => scrapeEntry(context, entry)))
  for (const row of results) {
    if (!row) continue
    appendFileSync(OUT_PATH, `${JSON.stringify(row)}\n`)
    done.add(row.href)
  }
  completed += batch.length
  console.error(`  ${completed}/${work.length}`)
  await new Promise((r) => setTimeout(r, 400))
}

await browser.close()
writeFileSync(
  new URL('../data/scraped/thgl-scrape-meta.json', import.meta.url).pathname,
  JSON.stringify({ scrapedAt: new Date().toISOString(), count: done.size, source: BASE }, null, 2),
)
console.log(JSON.stringify({ scraped: work.length, total: done.size, out: OUT_PATH }, null, 2))