import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const pages = JSON.parse(readFileSync('/tmp/price-scrape/vendor-pages.json', 'utf8'))
const db = new DatabaseSync(dbPath)

const before = {
  schema: db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get().value,
  items: db.prepare('SELECT COUNT(*) AS n FROM items').get().n,
  descriptions: db.prepare('SELECT COUNT(*) AS n FROM item_descriptions').get().n,
  sample: db.prepare("SELECT id, name, buy_price, sell_price, description FROM items WHERE id = 'iron-ore'").get(),
}

const items = db.prepare('SELECT id, name FROM items').all()
const byName = new Map()
for (const item of items) {
  const list = byName.get(item.name) ?? []
  list.push(item.id)
  byName.set(item.name, list)
}

db.exec(`
  CREATE TABLE IF NOT EXISTS scraped_prices (
    id INTEGER PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES items(id),
    kind TEXT NOT NULL,
    amount_text TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT,
    vendor_name TEXT
  )
`)
db.exec('DELETE FROM scraped_prices')

const insert = db.prepare(`
  INSERT INTO scraped_prices (item_id, kind, amount_text, amount, currency, vendor_name)
  VALUES (?, ?, ?, ?, ?, ?)
`)

const seen = new Set()
let inserted = 0
let skippedMissing = 0
let skippedAmbiguous = 0
let skippedCurrency = 0
const missing = new Set()
const ambiguous = new Set()

db.exec('BEGIN')
for (const page of pages) {
  for (const quote of page.quotes ?? []) {
    if (quote.currency !== 'copper') {
      skippedCurrency += 1
      continue
    }
    const hits = byName.get(quote.name) ?? []
    if (hits.length === 0) {
      skippedMissing += 1
      missing.add(quote.name)
      continue
    }
    if (hits.length !== 1) {
      skippedAmbiguous += 1
      ambiguous.add(quote.name)
      continue
    }
    const key = `${hits[0]}|vendor|${quote.amount}|${quote.vendor}`
    if (seen.has(key)) continue
    seen.add(key)
    insert.run(hits[0], 'vendor', String(quote.amount), Number(quote.amount), 'copper', quote.vendor)
    inserted += 1
  }
}
db.exec('COMMIT')

const after = {
  schema: db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get().value,
  items: db.prepare('SELECT COUNT(*) AS n FROM items').get().n,
  descriptions: db.prepare('SELECT COUNT(*) AS n FROM item_descriptions').get().n,
  sample: db.prepare("SELECT id, name, buy_price, sell_price, description FROM items WHERE id = 'iron-ore'").get(),
  scraped: db.prepare('SELECT COUNT(*) AS n FROM scraped_prices').get().n,
  scrapedItems: db.prepare('SELECT COUNT(DISTINCT item_id) AS n FROM scraped_prices').get().n,
  iron: db.prepare("SELECT amount, currency, vendor_name FROM scraped_prices WHERE item_id = 'iron-ore' ORDER BY amount").all(),
}

const report = {
  before,
  after,
  inserted,
  skippedMissing,
  skippedAmbiguous,
  skippedCurrency,
  missingNames: [...missing].sort(),
  ambiguousNames: [...ambiguous].sort(),
  itemTextUnchanged: JSON.stringify(before.sample) === JSON.stringify(after.sample),
}
writeFileSync('/tmp/price-scrape/import-report.json', JSON.stringify(report, null, 2))
console.log(JSON.stringify({
  inserted,
  scrapedItems: after.scrapedItems,
  skippedMissing,
  skippedAmbiguous,
  schema: after.schema,
  items: after.items,
  itemTextUnchanged: report.itemTextUnchanged,
  ironQuotes: after.iron.length,
  ironLowest: after.iron[0],
}, null, 2))
db.close()
