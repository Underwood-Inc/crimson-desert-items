import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright'

const OUT = new URL('../data/scraped/thgl-item-index.json', import.meta.url).pathname
const CATEGORIES = ['materials', 'consumables', 'equipment', 'miscellaneous', 'documents']

mkdirSync(dirname(OUT), { recursive: true })

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
/** @type {Map<string, { name: string, href: string, category: string }>} */
const byHref = new Map()

for (const category of CATEGORIES) {
  console.error(`Indexing ${category}...`)
  await page.goto(`https://crimsondesert.th.gl/db/${category}`, {
    waitUntil: 'networkidle',
    timeout: 120_000,
  })
  for (let pass = 0; pass < 12; pass++) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(600)
  }
  const links = await page.locator(`a[href^="/db/${category}/item_"]`).evaluateAll((els) =>
    els.map((a) => ({
      href: a.getAttribute('href') ?? '',
      name: a.textContent?.trim() ?? '',
    })),
  )
  for (const link of links) {
    if (!link.href || !link.name) continue
    byHref.set(link.href, { name: link.name, href: link.href, category })
  }
  console.error(`  ${category}: ${links.length} links, unique total ${byHref.size}`)
}

const index = [...byHref.values()].sort((a, b) => a.name.localeCompare(b.name))
writeFileSync(OUT, JSON.stringify(index, null, 2))
console.log(JSON.stringify({ out: OUT, count: index.length }, null, 2))
await browser.close()