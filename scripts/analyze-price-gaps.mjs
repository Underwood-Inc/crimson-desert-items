import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import {
  buildCraftProfitRows,
  summarizeCraftProfits,
  parseVendorPriceQuotes,
} from '../src/molecules/catalog/craftingCost.ts'
import { parseStoredTokens } from '../src/atoms/storedTokens.ts'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const db = openNodeSqlite(dbPath)

const catalog = new SqliteItemCatalog(db)
const before = summarizeCraftProfits(buildCraftProfitRows(catalog.listCraftingCatalog()))

const rebuy = db.all(
  `SELECT item_id, lines_json FROM item_sections WHERE title = 'Rebuy from Merchant' LIMIT 5`,
)
const rebuyQuotes = rebuy.map((r) => ({
  id: r.item_id,
  quotes: parseVendorPriceQuotes(parseStoredTokens(r.lines_json)),
  tokens: parseStoredTokens(r.lines_json).slice(-8),
}))

const scrapedBuy = db.all(
  `SELECT COUNT(*) AS c FROM scraped_prices WHERE kind = 'buy' AND currency IN ('copper','silver')`,
)[0]
const scrapedBuyItems = db.all(
  `SELECT COUNT(DISTINCT item_id) AS c FROM scraped_prices WHERE kind = 'buy'`,
)[0]

const sellSamples = db.all(
  `SELECT id, sell_price FROM items WHERE sell_price IS NOT NULL AND sell_price != '' AND sell_price NOT GLOB '[0-9]*' LIMIT 15`,
)

const decimalSell = db.all(
  `SELECT COUNT(*) AS c FROM items WHERE sell_price GLOB '*.*' AND cannot_sell = 0`,
)[0]

const soldByC1 = db.all(
  `SELECT COUNT(*) AS c FROM item_sections WHERE title = 'Sold By' AND collection = 'catalog_1'`,
)[0]

const soldByQuotesC1 = db.all(
  `SELECT item_id, lines_json FROM item_sections WHERE title = 'Sold By' AND collection = 'catalog_1' LIMIT 3`,
).map((r) => ({ id: r.item_id, quotes: parseVendorPriceQuotes(parseStoredTokens(r.lines_json)) }))

console.log(JSON.stringify({ before, scrapedBuy, scrapedBuyItems, decimalSell, soldByC1, rebuyQuotes, sellSamples, soldByQuotesC1 }, null, 2))