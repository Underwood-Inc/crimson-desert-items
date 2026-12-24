import { readFileSync, writeFileSync } from 'node:fs'
import { buildCraftProfitRows } from '../src/molecules/catalog/craftingCost.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const outPath = new URL('../data/scraped/crafting-unpriced-reasons.json', import.meta.url).pathname
const mergeReportPath = new URL('../data/scraped/thgl-merge-report.json', import.meta.url).pathname

const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const rows = buildCraftProfitRows(catalog.listCraftingCatalog())

/** @type {Map<string, string[]>} */
const stockUnmatchedByName = new Map()
try {
  const merge = JSON.parse(readFileSync(mergeReportPath, 'utf8'))
  for (const row of merge.stockUnmatchedSample ?? []) {
    const key = row.itemName?.trim().toLowerCase() ?? ''
    if (!key) continue
    const list = stockUnmatchedByName.get(key) ?? []
    if (!list.includes(row.reason)) list.push(row.reason)
    stockUnmatchedByName.set(key, list)
  }
} catch {
  // merge report optional before first run
}

const unpriced = []
for (const row of rows) {
  if (row.complete) continue
  const reasons = []
  if (row.craftCostCopper == null) {
    reasons.push('no_sourced_material_vendor_prices')
  }
  if (!row.cannotSell && row.sellCopper == null) {
    reasons.push('no_sourced_sell_price')
  }
  const stockReasons = stockUnmatchedByName.get(row.name.trim().toLowerCase())
  if (stockReasons?.length) {
    reasons.push(`vendor_stock_unmatched:${stockReasons.join(',')}`)
  }
  unpriced.push({
    itemId: row.itemId,
    name: row.name,
    status: row.status,
    reasons,
  })
}

const report = {
  generatedAt: new Date().toISOString(),
  incompleteCount: unpriced.length,
  items: unpriced,
}
writeFileSync(outPath, JSON.stringify(report, null, 2))
console.log(
  JSON.stringify({
    incomplete: unpriced.length,
    materialMissing: unpriced.filter((r) => r.reasons.includes('no_sourced_material_vendor_prices'))
      .length,
    sellMissing: unpriced.filter((r) => r.reasons.includes('no_sourced_sell_price')).length,
    wrote: outPath,
  }),
)