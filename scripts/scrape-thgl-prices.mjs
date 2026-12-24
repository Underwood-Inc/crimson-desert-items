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
const scrapeAllIndex = process.env.THGL_ALL_INDEX === '1'
const targets = new Set(JSON.parse(readFileSync(TARGET_NAMES_PATH, 'utf8')).map((n) => n.toLowerCase()))

/** Queue index rows: all hrefs when THGL_ALL_INDEX=1, else crafting-related names only. */
const seenHref = new Set()
const queue = []
for (const entry of index) {
  if (!scrapeAllIndex && !targets.has(entry.name.toLowerCase())) continue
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
const categoryPriority = new Map([
  ['materials', 0],
  ['consumables', 1],
  ['recipes', 2],
  ['equipment', 3],
  ['miscellaneous', 4],
])
pending.sort((left, right) => {
  const pl = categoryPriority.get(left.category) ?? 9
  const pr = categoryPriority.get(right.category) ?? 9
  if (pl !== pr) return pl - pr
  return left.name.localeCompare(right.name)
})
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
    const vendorLinkTexts = await page.evaluate(() => {
      const soldByHeader = [...document.querySelectorAll('div')].find(
        (el) => el.textContent?.trim() === 'Sold by',
      )
      const block = soldByHeader?.parentElement
      const links = block
        ? [...block.querySelectorAll('a[href*="/db/vendors/"]')]
        : []
      if (links.length > 0) {
        return links.map((a) => ({
          href: a.getAttribute('href') ?? '',
          text: a.textContent ?? '',
        }))
      }
      const flow = [...document.querySelectorAll('h2,section')].find((el) =>
        /crafting flowchart/i.test(el.textContent ?? ''),
      )
      const flowRoot = flow?.closest('section') ?? flow?.parentElement
      const flowSet = new Set(
        flowRoot ? [...flowRoot.querySelectorAll('a[href*="/db/vendors/"]')] : [],
      )
      return [...document.querySelectorAll('a[href*="/db/vendors/"]')]
        .filter((a) => !flowSet.has(a))
        .map((a) => ({
          href: a.getAttribute('href') ?? '',
          text: a.textContent ?? '',
        }))
    })
    const descriptionLead = bodyText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .find((line, i, arr) => {
        const next = arr[i + 1]
        if (next === 'PRICE' && line.length >= 40) return true
        return false
      }) ?? null
    const parsed = parseThglItemPage({
      name,
      href: entry.href,
      category: entry.category,
      bodyText,
      vendorLinkTexts,
    })
    if (descriptionLead) parsed.descriptionLead = descriptionLead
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