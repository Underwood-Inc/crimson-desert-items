import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { collectRecipes } from '../src/molecules/catalog/craftingCost.ts'
import { inferSellCopper, parseVendorLinkText, streetVendorFromHref } from './thgl-parse.mjs'
import {
  itemIdFromThglHref,
  resolveItemForThglPage,
  resolveItemIdForVendorStock,
} from './thgl-item-resolve.mjs'

const INDEX_PATH = new URL('../data/scraped/thgl-item-index.json', import.meta.url).pathname
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const JSONL = new URL('../data/scraped/thgl-prices.jsonl', import.meta.url).pathname
const VENDOR_JSONL = new URL('../data/scraped/thgl-vendor-stock.jsonl', import.meta.url).pathname
const REPORT = new URL('../data/scraped/thgl-merge-report.json', import.meta.url).pathname
const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

const lines = readFileSync(JSONL, 'utf8').trim().split('\n').filter(Boolean)
const allScrapedPages = lines.map((line) => JSON.parse(line))
const pages = allScrapedPages.filter(
  (page) => page.name && page.name !== '429' && (page.vendors?.length > 0 || page.priceCopper != null),
)
/** @type {Map<string, { href: string, descriptionLead: string }[]>} */
const thglPagesByName = new Map()
for (const page of allScrapedPages) {
  if (!page.name) continue
  const key = page.name.trim().toLowerCase()
  const list = thglPagesByName.get(key) ?? []
  list.push({ href: page.href, descriptionLead: page.descriptionLead ?? '' })
  thglPagesByName.set(key, list)
}
const resolveOpts = { thglPagesByName }
/** @type {{ vendorName: string, rows: { itemName: string, copper: number }[] }[]} */
const vendorPages = existsVendorFile()
  ? readFileSync(VENDOR_JSONL, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
  : []

function existsVendorFile() {
  try {
    readFileSync(VENDOR_JSONL)
    return true
  } catch {
    return false
  }
}

const db = new DatabaseSync(dbPath)
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const craftingInput = catalog.listCraftingCatalog()
const craftableIds = new Set([...collectRecipes(craftingInput).keys()])

const items = db.prepare('SELECT id, name, category, cannot_sell, description FROM items').all()
/** @type {Map<string, string[]>} */
const byName = new Map()
/** @type {Map<string, { description: string | null, cannot_sell: boolean, category: string | null }>} */
const itemsById = new Map()
for (const item of items) {
  const key = item.name.trim().toLowerCase()
  const list = byName.get(key) ?? []
  list.push(item.id)
  byName.set(key, list)
  itemsById.set(item.id, {
    description: item.description ?? null,
    cannot_sell: Boolean(item.cannot_sell),
    category: item.category ?? null,
  })
}

const before = {
  rows: db.prepare('SELECT COUNT(*) AS n FROM scraped_prices').get().n,
  vendor: db.prepare("SELECT COUNT(*) AS n FROM scraped_prices WHERE kind='vendor'").get().n,
  sell: db.prepare("SELECT COUNT(*) AS n FROM scraped_prices WHERE kind='sell'").get().n,
}

const existing = new Set(
  db
    .prepare("SELECT item_id, kind, amount, currency, ifnull(vendor_name,'') AS vendor_name FROM scraped_prices")
    .all()
    .map((r) => `${r.item_id}|${r.kind}|${r.amount}|${r.currency}|${r.vendor_name}`),
)

const insert = db.prepare(`
  INSERT INTO scraped_prices (item_id, kind, amount_text, amount, currency, vendor_name)
  VALUES (?, ?, ?, ?, ?, ?)
`)

let addedVendor = 0
let addedVendorStock = 0
let addedSell = 0
let skippedAmbiguous = 0
let skippedUnmatched = 0
let skippedDescriptionMismatch = 0
const ambiguous = []
const unmatched = []
const descriptionMismatch = []
/** @type {Map<string, string>} */
const hrefToItemId = new Map()
const thglIndex = JSON.parse(readFileSync(INDEX_PATH, 'utf8'))
/** @type {Map<string, { name: string, href: string }>} */
const indexByHref = new Map(thglIndex.map((entry) => [entry.href, entry]))
/** @type {Map<string, string>} */
const descriptionByHref = new Map(
  pages.filter((p) => p.href && p.descriptionLead).map((p) => [p.href, p.descriptionLead]),
)
for (const entry of thglIndex) {
  const lead = descriptionByHref.get(entry.href) ?? ''
  const resolved = resolveItemForThglPage(
    { name: entry.name, href: entry.href, descriptionLead: lead },
    byName,
    itemsById,
    resolveOpts,
  )
  if (resolved.itemId) {
    hrefToItemId.set(entry.href, resolved.itemId)
    continue
  }
  const fromSlug = itemIdFromThglHref(entry.href, itemsById)
  if (fromSlug) {
    hrefToItemId.set(entry.href, fromSlug)
    continue
  }
  const indexName = entry.name.replace(/\s+#$/u, '').trim().toLowerCase()
  const nameHits = byName.get(indexName) ?? []
  if (nameHits.length === 1) {
    hrefToItemId.set(entry.href, nameHits[0])
  }
}

let skippedStockMismatch = 0
let skippedStockAmbiguous = 0
let skippedStockUnmatched = 0
/** @type {{ itemHref: string | null, itemName: string, vendorName: string, reason: string }[]} */
const stockUnmatched = []

const removedBeforeRebuild = db.prepare('SELECT COUNT(*) AS n FROM scraped_prices').get().n
db.exec('DELETE FROM scraped_prices')
existing.clear()

db.exec('BEGIN')
for (const page of pages) {
  const resolved = resolveItemForThglPage(page, byName, itemsById, resolveOpts)
  if (!resolved.itemId) {
    if (resolved.reason === 'description_mismatch') {
      skippedDescriptionMismatch++
      descriptionMismatch.push({ name: page.name, href: page.href })
    } else if (resolved.reason === 'ambiguous') {
      skippedAmbiguous++
      ambiguous.push({ name: page.name, ids: resolved.candidateIds ?? [] })
    } else {
      skippedUnmatched++
      unmatched.push(page.name)
    }
    continue
  }
  const itemId = resolved.itemId
  hrefToItemId.set(page.href, itemId)
  const itemRow = itemsById.get(itemId)
  const cannotSell = Boolean(itemRow?.cannot_sell)
  const craftableOutput = craftableIds.has(itemId)
  const materialCategory =
    page.category === 'materials' ||
    page.category === 'miscellaneous' ||
    page.category === 'consumables'

  for (const vendor of page.vendors) {
    const reparsed = parseVendorLinkText(vendor.text ?? '', vendor.href ?? '')
    if (!reparsed) continue
    let vendorName = reparsed.vendorName
    const street = streetVendorFromHref(vendor.href ?? '')
    if (street) vendorName = street.vendorName
    const copper = reparsed.copper
    const key = `${itemId}|vendor|${copper}|copper|${vendorName}`
    if (existing.has(key)) continue
    existing.add(key)
    insert.run(itemId, 'vendor', String(copper), copper, 'copper', vendorName)
    addedVendor++
  }

  if (page.vendors.length === 0 && page.priceCopper != null && materialCategory && !craftableOutput) {
    const key = `${itemId}|listed|${page.priceCopper}|copper|`
    if (!existing.has(key)) {
      existing.add(key)
      insert.run(itemId, 'listed', String(page.priceCopper), page.priceCopper, 'copper', null)
      addedVendor++
    }
  }

  const sellCopper = inferSellCopper(page, { craftableOutput, cannotSell })
  if (sellCopper != null) {
    const key = `${itemId}|sell|${sellCopper}|copper|th.gl PRICE`
    if (!existing.has(key)) {
      existing.add(key)
      insert.run(itemId, 'sell', String(sellCopper), sellCopper, 'copper', 'th.gl PRICE')
      addedSell++
    }
  }
}

const stockCtx = {
  indexByHref,
  hrefToItemIdFromPages: hrefToItemId,
  descriptionByHref,
  byName,
  itemsById,
  thglPagesByName,
}

for (const vendorPage of vendorPages) {
  for (const row of vendorPage.rows ?? []) {
    const resolved = resolveItemIdForVendorStock(
      { itemHref: row.itemHref, itemName: row.itemName },
      stockCtx,
    )
    if (!resolved.itemId) {
      if (resolved.reason === 'description_mismatch') skippedStockMismatch++
      else if (resolved.reason === 'ambiguous') skippedStockAmbiguous++
      else skippedStockUnmatched++
      if (stockUnmatched.length < 500) {
        stockUnmatched.push({
          itemHref: row.itemHref ?? null,
          itemName: row.itemName ?? '',
          vendorName: vendorPage.vendorName ?? '',
          reason: resolved.reason ?? 'unmatched',
        })
      }
      continue
    }
    const itemId = resolved.itemId
    if (row.itemHref) hrefToItemId.set(row.itemHref, itemId)
    const copper = row.copper
    const key = `${itemId}|vendor|${copper}|copper|${vendorPage.vendorName}`
    if (existing.has(key)) continue
    existing.add(key)
    insert.run(itemId, 'vendor', String(copper), copper, 'copper', vendorPage.vendorName)
    addedVendorStock++
  }
}

db.exec('COMMIT')

const after = {
  rows: db.prepare('SELECT COUNT(*) AS n FROM scraped_prices').get().n,
  vendor: db.prepare("SELECT COUNT(*) AS n FROM scraped_prices WHERE kind='vendor'").get().n,
  sell: db.prepare("SELECT COUNT(*) AS n FROM scraped_prices WHERE kind='sell'").get().n,
}

const report = {
  source: 'crimsondesert.th.gl',
  pages: pages.length,
  before,
  after,
  removedBeforeRebuild,
  addedVendor,
  addedVendorStock,
  addedSell,
  vendorPages: vendorPages.length,
  skippedAmbiguous,
  skippedUnmatched,
  skippedDescriptionMismatch,
  skippedStockMismatch,
  skippedStockAmbiguous,
  skippedStockUnmatched,
  hrefMappings: hrefToItemId.size,
  itemsWithVendorPrice: db
    .prepare("SELECT COUNT(DISTINCT item_id) AS n FROM scraped_prices WHERE kind='vendor'")
    .get().n,
  ambiguousSample: ambiguous.slice(0, 30),
  unmatchedSample: unmatched.slice(0, 30),
  descriptionMismatchSample: descriptionMismatch.slice(0, 30),
  stockUnmatchedSample: stockUnmatched.slice(0, 80),
  stockUnmatchedTotal: stockUnmatched.length,
}
writeFileSync(REPORT, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
db.close()