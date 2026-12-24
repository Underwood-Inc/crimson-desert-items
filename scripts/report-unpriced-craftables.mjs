import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { buildCraftProfitRows } from '../src/molecules/catalog/craftingCost.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const outPath = new URL('../data/scraped/crafting-unpriced-reasons.json', import.meta.url).pathname
const mergeReportPath = new URL('../data/scraped/thgl-merge-report.json', import.meta.url).pathname

const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const db = new DatabaseSync(dbPath)
const rows = buildCraftProfitRows(catalog.listCraftingCatalog())

const scrapedCounts = new Map(
  db
    .prepare(
      `SELECT item_id,
              SUM(CASE WHEN kind='vendor' THEN 1 ELSE 0 END) AS vendor_n,
              SUM(CASE WHEN kind='sell' THEN 1 ELSE 0 END) AS sell_n,
              SUM(CASE WHEN kind='listed' THEN 1 ELSE 0 END) AS listed_n
       FROM scraped_prices GROUP BY item_id`,
    )
    .all()
    .map((row) => [row.item_id, row]),
)

/** @type {Map<string, { reasons: string[], href: string | null }[]>} */
const stockUnmatchedByName = new Map()
try {
  const merge = JSON.parse(readFileSync(mergeReportPath, 'utf8'))
  for (const row of merge.stockUnmatchedSample ?? []) {
    const key = row.itemName?.trim().toLowerCase() ?? ''
    if (!key) continue
    const list = stockUnmatchedByName.get(key) ?? []
    list.push({
      href: row.itemHref ?? null,
      reasons: [
        row.reason ?? 'unmatched',
        row.vendorName ? `vendor_stock_row@${row.vendorName}` : 'vendor_stock_row',
      ],
    })
    stockUnmatchedByName.set(key, list)
  }
} catch {
  // optional
}

const soldByTokens = new Map(
  db
    .prepare(`SELECT item_id, lines_json FROM item_sections WHERE title='Sold By'`)
    .all()
    .map((row) => [row.item_id, row.lines_json]),
)

function explainItem(row) {
  const checks = []
  const scraped = scrapedCounts.get(row.itemId) ?? { vendor_n: 0, sell_n: 0, listed_n: 0 }
  checks.push({
    source: 'scraped_prices.vendor',
    found: scraped.vendor_n > 0,
    detail:
      scraped.vendor_n > 0
        ? `${scraped.vendor_n} vendor quote(s) in SQLite`
        : 'no th.gl item-page or vendor-stock vendor rows merged for this item',
  })
  checks.push({
    source: 'scraped_prices.sell',
    found: scraped.sell_n > 0,
    detail:
      scraped.sell_n > 0
        ? `${scraped.sell_n} sell quote(s) from th.gl PRICE line`
        : 'no merged th.gl sell row (item may not expose PRICE on th.gl or description match failed)',
  })
  checks.push({
    source: 'scraped_prices.listed',
    found: scraped.listed_n > 0,
    detail:
      scraped.listed_n > 0
        ? `${scraped.listed_n} listed material quote(s)`
        : 'no th.gl listed price for material-style rows',
  })
  const soldBy = soldByTokens.get(row.itemId)
  checks.push({
    source: 'item_sections.Sold By',
    found: Boolean(soldBy),
    detail: soldBy
      ? 'stored Sold By tokens exist (presentation only; not used as craft cost without scraped join)'
      : 'no Sold By section in catalog SQLite',
  })
  const stockHits = stockUnmatchedByName.get(row.name.trim().toLowerCase()) ?? []
  if (stockHits.length > 0) {
    checks.push({
      source: 'thgl-vendor-stock.jsonl',
      found: false,
      detail: `vendor-stock row(s) skipped in merge: ${JSON.stringify(stockHits.slice(0, 3))}`,
    })
  }
  const causes = []
  if (row.craftCostCopper == null) {
    const materialOk = checks.filter((c) =>
      ['scraped_prices.vendor', 'scraped_prices.listed'].includes(c.source),
    )
    if (!materialOk.some((c) => c.found)) {
      causes.push(
        'material_cost: no scraped vendor or listed price for recipe inputs (check input item ids in scraped_prices)',
      )
    } else {
      causes.push(
        'material_cost: some recipe inputs still lack merged vendor/listed prices after craft rollup',
      )
    }
  }
  if (!row.cannotSell && row.sellCopper == null) {
    if (!checks.find((c) => c.source === 'scraped_prices.sell')?.found) {
      causes.push('sell: no th.gl sell quote merged; item_stats sell alone is not auto-used for craft board')
    } else {
      causes.push('sell: scraped sell present but craft row still null (currency/rollup mismatch)')
    }
  }
  return { checks, causes }
}

const unpriced = []
for (const row of rows) {
  if (row.complete) continue
  const { checks, causes } = explainItem(row)
  unpriced.push({
    itemId: row.itemId,
    name: row.name,
    status: row.status,
    craftCostCopper: row.craftCostCopper,
    sellCopper: row.sellCopper,
    causes,
    sourcesChecked: checks,
  })
}

const report = {
  generatedAt: new Date().toISOString(),
  incompleteCount: unpriced.length,
  scrapedPrices: {
    total: db.prepare('SELECT COUNT(*) AS n FROM scraped_prices').get().n,
    vendor: db.prepare("SELECT COUNT(*) AS n FROM scraped_prices WHERE kind='vendor'").get().n,
    sell: db.prepare("SELECT COUNT(*) AS n FROM scraped_prices WHERE kind='sell'").get().n,
  },
  items: unpriced,
}
writeFileSync(outPath, JSON.stringify(report, null, 2))
db.close()
console.log(
  JSON.stringify({
    incomplete: unpriced.length,
    scrapedTotal: report.scrapedPrices.total,
    scrapedVendor: report.scrapedPrices.vendor,
    wrote: outPath,
  }),
)