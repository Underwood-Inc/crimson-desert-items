import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { labeledSellQuotes } from '../molecules/catalog/sellQuotePresentation.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('sell quote catalog sweep', () => {
  test('labels sell quotes for items with stored and scraped prices', () => {
    let labeled = 0
    let multiSource = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const quotes = labeledSellQuotes(
        catalog.getScrapedPriceQuotes(row.id),
        item.sellPrice,
        item.cannotSell,
      )
      if (quotes.length > 0) {
        labeled += 1
        if (quotes.length > 1) multiSource += 1
      }
    }
    expect(labeled).toBeGreaterThan(500)
    expect(multiSource).toBeGreaterThan(5)
  }, 120_000)
})