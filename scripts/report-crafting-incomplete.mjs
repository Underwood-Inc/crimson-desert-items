import { writeFileSync } from 'node:fs'
import { buildCraftProfitRows, summarizeCraftProfits } from '../src/molecules/catalog/craftingCost.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const outPath = new URL('../data/scraped/crafting-incomplete-summary.json', import.meta.url).pathname

const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const rows = buildCraftProfitRows(catalog.listCraftingCatalog())
const summary = summarizeCraftProfits(rows)

const incompleteRows = rows.filter((row) => !row.complete)
const materialMissing = incompleteRows.filter((row) => row.craftCostCopper == null)
const sellMissing = incompleteRows.filter(
  (row) => !row.cannotSell && row.sellCopper == null && row.craftCostCopper != null,
)

const report = {
  sourcesChecked: [
    'public/data/crimson-desert-items.sqlite item_stats buy/sell',
    'item_sections Sold By vendor tokens',
    'scraped_prices from crimsondesert.th.gl item pages (vendor links + PRICE line)',
    'scraped_prices th.gl listed price for materials without vendor links',
    'data/scraped/thgl-vendor-stock.jsonl (merged when present)',
  ],
  summary,
  incompleteSample: incompleteRows.slice(0, 25).map((row) => ({
    itemId: row.itemId,
    name: row.name,
    status: row.status,
    craftCostCopper: row.craftCostCopper,
    sellCopper: row.sellCopper,
  })),
  materialMissingCount: materialMissing.length,
  sellMissingCount: sellMissing.length,
}

writeFileSync(outPath, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report.summary, null, 2))