import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'
import { resolveItemForThglPage } from './thgl-item-resolve.mjs'
import { buildCraftProfitRows, summarizeCraftProfits } from '../src/molecules/catalog/craftingCost.ts'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const JSONL = new URL('../data/scraped/thgl-prices.jsonl', import.meta.url).pathname

const db = new DatabaseSync(dbPath, { readOnly: true })
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const allPages = readFileSync(JSONL, 'utf8')
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => JSON.parse(line))
const thglPagesByName = new Map()
for (const page of allPages) {
  if (!page.name) continue
  const key = page.name.trim().toLowerCase()
  const list = thglPagesByName.get(key) ?? []
  list.push({ href: page.href, descriptionLead: page.descriptionLead ?? '' })
  thglPagesByName.set(key, list)
}
const resolveOpts = { thglPagesByName }
const pages = allPages

const items = db.prepare('SELECT id, name, description, category, cannot_sell, sell_price FROM items').all()
const byName = new Map()
const itemsById = new Map()
for (const item of items) {
  const key = item.name.trim().toLowerCase()
  const list = byName.get(key) ?? []
  list.push(item.id)
  byName.set(key, list)
  itemsById.set(item.id, {
    description: item.description,
    category: item.category,
    cannot_sell: Boolean(item.cannot_sell),
  })
}

const scrapedIds = new Set(
  db.prepare('SELECT DISTINCT item_id FROM scraped_prices').all().map((r) => r.item_id),
)
const sellPriceIds = new Set(
  items.filter((r) => r.sell_price != null && r.sell_price > 0).map((r) => r.id),
)

/** Sellable catalog items with unique name + th.gl price but no merged price yet. */
const gapCohort = []
for (const page of pages) {
  if (page.priceCopper == null && (!page.vendors || page.vendors.length === 0)) continue
  const nameKey = (page.name ?? '').trim().toLowerCase()
  const hits = byName.get(nameKey) ?? []
  if (hits.length !== 1) continue
  const itemId = hits[0]
  const meta = itemsById.get(itemId)
  if (meta?.cannot_sell) continue
  if (scrapedIds.has(itemId) || sellPriceIds.has(itemId)) continue
  const resolved = resolveItemForThglPage(
    {
      name: page.name,
      href: page.href,
      descriptionLead: page.descriptionLead ?? '',
    },
    byName,
    itemsById,
    resolveOpts,
  )
  gapCohort.push({
    itemId,
    name: page.name,
    href: page.href,
    priceCopper: page.priceCopper,
    vendorCount: page.vendors?.length ?? 0,
    resolveNow: resolved.itemId,
    resolveReason: resolved.reason,
  })
}

const crafting = summarizeCraftProfits(buildCraftProfitRows(catalog.listCraftingCatalog()))
const scrapedRows = db.prepare('SELECT COUNT(*) AS n FROM scraped_prices').get().n

const cannotSellWithThglPrice = []
for (const page of pages) {
  if (page.priceCopper == null) continue
  const hits = byName.get((page.name ?? '').trim().toLowerCase()) ?? []
  if (hits.length !== 1) continue
  const itemId = hits[0]
  if (!itemsById.get(itemId)?.cannot_sell) continue
  cannotSellWithThglPrice.push({ itemId, name: page.name, priceCopper: page.priceCopper })
}

const report = {
  scrapedPriceRows: scrapedRows,
  crafting,
  gapCohortSize: gapCohort.length,
  gapWouldResolveNow: gapCohort.filter((row) => row.resolveNow).length,
  gapStillBlocked: gapCohort.filter((row) => !row.resolveNow).length,
  gapBlockedSample: gapCohort.filter((row) => !row.resolveNow).slice(0, 15),
  gapResolvedSample: gapCohort.filter((row) => row.resolveNow).slice(0, 15),
  cannotSellWithThglPriceCount: cannotSellWithThglPrice.length,
  cannotSellWithThglPriceSample: cannotSellWithThglPrice.slice(0, 12),
}

console.log(JSON.stringify(report, null, 2))
db.close()