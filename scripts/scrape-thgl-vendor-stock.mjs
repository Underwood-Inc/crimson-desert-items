import { appendFileSync, writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright'

const OUT = new URL('../data/scraped/thgl-vendor-stock.jsonl', import.meta.url).pathname
const BASE = 'https://crimsondesert.th.gl'
mkdirSync(dirname(OUT), { recursive: true })

/**
 * @param {string} text
 */
function parseStockLink(text) {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const match = normalized.match(/^(.*?)(\d[\d,]*)\s*Copper(?:\s*·|$)/i)
  if (!match) return null
  const copper = Number(match[2].replaceAll(',', ''))
  if (!Number.isFinite(copper)) return null
  return { itemName: match[1].trim(), copper, text: normalized }
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto(`${BASE}/db/vendors`, { waitUntil: 'networkidle', timeout: 120_000 })
for (let i = 0; i < 8; i++) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(500)
}
const vendorHrefs = await page.locator('a[href^="/db/vendors/vendor_"]').evaluateAll((els) => [
  ...new Set(els.map((a) => a.getAttribute('href')).filter(Boolean)),
])
console.error(`Vendor pages: ${vendorHrefs.length}`)

const done = existsSync(OUT)
  ? new Set(
      readFileSync(OUT, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l).vendorHref),
    )
  : new Set()

let scraped = 0
for (const href of vendorHrefs) {
  if (done.has(href)) continue
  await page.goto(`${BASE}${href}`, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await page.waitForTimeout(900)
  const vendorName = (await page.locator('h1').first().textContent())?.trim() ?? href
  const stock = await page.locator('a[href*="/item_"]').evaluateAll((els) =>
    els.map((a) => ({
      href: a.getAttribute('href') ?? '',
      text: a.textContent ?? '',
    })),
  )
  /** @type {{ itemName: string, copper: number, itemHref: string }[]} */
  const rows = []
  for (const entry of stock) {
    const parsed = parseStockLink(entry.text)
    if (!parsed || !entry.href) continue
    rows.push({ itemName: parsed.itemName, copper: parsed.copper, itemHref: entry.href })
  }
  appendFileSync(OUT, `${JSON.stringify({ vendorHref: href, vendorName, rows })}\n`)
  done.add(href)
  scraped++
  if (scraped % 25 === 0) console.error(`  vendors ${scraped}`)
  await page.waitForTimeout(250)
}

await browser.close()
console.log(JSON.stringify({ vendorsScraped: scraped, out: OUT }, null, 2))