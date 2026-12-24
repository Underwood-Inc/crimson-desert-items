import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'
import {
  buildCraftProfitRows,
  bareStoredPriceToCopper,
  vendorQuoteToCopper,
  summarizeCraftProfits,
} from '../src/molecules/catalog/craftingCost.ts'
import { toCopper } from '../src/molecules/catalog/currency.ts'

const catalog = new SqliteItemCatalog(openNodeSqlite('public/data/crimson-desert-items.sqlite'))
const input = catalog.listCraftingCatalog()

const rows = buildCraftProfitRows(input)
const summary = summarizeCraftProfits(rows)
const complete = rows.filter((r) => r.complete)

function scrapedVendorCopperOnly(item) {
  const quotes = (item.scrapedQuotes ?? []).filter((q) => q.kind === 'vendor')
  if (quotes.length === 0) return null
  return Math.min(...quotes.map((q) => toCopper(q.value, q.currency)))
}

function storedVendorCopperOnly(item) {
  const amounts = (item.vendorQuotes ?? []).map((q) => vendorQuoteToCopper(q)).filter((v) => v != null)
  if (amounts.length === 0) return null
  return Math.min(...amounts)
}

function sellCopperScrapedOnly(item) {
  const sells = (item.scrapedQuotes ?? []).filter((q) => q.kind === 'sell')
  if (sells.length === 0) return null
  const values = sells.map((q) => toCopper(q.value, q.currency))
  if (values.some((v) => v !== values[0])) return null
  return values[0]
}

let gainedBoth = 0
let gainedVendorOnly = 0
let gainedSellOnly = 0
for (const row of complete) {
  const item = input.items.find((i) => i.id === row.itemId)
  if (!item) continue
  const hadScrapedVendor = scrapedVendorCopperOnly(item) != null
  const hadStoredVendor = storedVendorCopperOnly(item) != null
  const hadScrapedSell = sellCopperScrapedOnly(item) != null
  const hadBareSell = bareStoredPriceToCopper(item.sellPrice) != null
  const newVendor = !hadScrapedVendor && hadStoredVendor
  const newSell = !hadScrapedSell && hadBareSell
  if (newVendor && newSell) gainedBoth++
  else if (newVendor) gainedVendorOnly++
  else if (newSell) gainedSellOnly++
}

console.log(
  JSON.stringify(
    {
      summary,
      completeCount: complete.length,
      newlyCompleteAttributed: {
        storedVendorOnly: gainedVendorOnly,
        bareSellOnly: gainedSellOnly,
        bothNewSources: gainedBoth,
        alreadyHadScrapedVendorAndOrSell:
          complete.length - gainedVendorOnly - gainedSellOnly - gainedBoth,
      },
      itemsWithStoredVendorQuotes: input.items.filter((i) => i.vendorQuotes.length > 0).length,
      itemsWithStoredButNoScrapedVendor: input.items.filter(
        (i) => i.vendorQuotes.length > 0 && !(i.scrapedQuotes ?? []).some((q) => q.kind === 'vendor'),
      ).length,
    },
    null,
    2,
  ),
)