/**
 * Re-fetch every href in thgl-prices.jsonl with Sold-by-only vendor scraping.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright'
import { parseThglItemPage } from './thgl-parse.mjs'

const JSONL = new URL('../data/scraped/thgl-prices.jsonl', import.meta.url).pathname
const OUT = new URL('../data/scraped/thgl-prices-rescrape.jsonl', import.meta.url).pathname
const BASE = 'https://crimsondesert.th.gl'
const concurrency = Number(process.env.THGL_CONCURRENCY ?? '4')

mkdirSync(dirname(OUT), { recursive: true })

const lines = readFileSync(JSONL, 'utf8').trim().split('\n').filter(Boolean)
/** @type {Map<string, { name: string, href: string, category: string }>} */
const byHref = new Map()
for (const line of lines) {
  const row = JSON.parse(line)
  if (row.href) byHref.set(row.href, { name: row.name, href: row.href, category: row.category })
}

const queue = [...byHref.values()]
console.error(`Re-scraping ${queue.length} item pages`)

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
})

async function scrapeEntry(entry) {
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
      const links = block ? [...block.querySelectorAll('a[href*="/db/vendors/"]')] : []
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
    const parsed = parseThglItemPage({
      name,
      href: entry.href,
      category: entry.category,
      bodyText,
      vendorLinkTexts,
    })
    if (parsed.name === '429' || bodyText.includes('Too Many Requests')) return null
    if (!parsed.priceCopper && parsed.vendors.length === 0) return null
    return parsed
  } finally {
    await page.close()
  }
}

const outLines = []
let done = 0
for (let i = 0; i < queue.length; i += concurrency) {
  const batch = queue.slice(i, i + concurrency)
  const results = await Promise.all(batch.map((entry) => scrapeEntry(entry)))
  for (const row of results) {
    if (row) outLines.push(JSON.stringify(row))
  }
  done += batch.length
  console.error(`  ${done}/${queue.length}`)
  await new Promise((r) => setTimeout(r, 400))
}

writeFileSync(OUT, `${outLines.join('\n')}\n`)
writeFileSync(JSONL, `${outLines.join('\n')}\n`)
await browser.close()
console.log(JSON.stringify({ pages: outLines.length, out: JSONL }, null, 2))