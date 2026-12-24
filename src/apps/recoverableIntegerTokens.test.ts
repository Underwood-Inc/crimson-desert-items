import { describe, expect, test } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { isBarePrice, bareStoredPriceToCopper } from '../molecules/catalog/craftingCost.ts'
import { labeledRecoverablePrices } from '../molecules/catalog/recoverablePricing.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { expandShopLabel } from '../molecules/catalog/vendorPresentation.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

describe('integer recoverable tokens', () => {
  test('render as silver-scale display amounts, not raw copper', () => {
    const rows = openNodeSqlite(dbPath).all<{ item_id: string }>(
      `SELECT item_id FROM item_sections WHERE title = 'Recoverable Items'`,
    )
    const integers: string[] = []
    for (const { item_id: itemId } of rows) {
      const item = catalog.getItemDetail(itemId)
      if (!item) continue
      const section = item.sections.find((entry) => entry.title === 'Recoverable Items')
      if (!section) continue
      const tokens = section.lineTokens
      const tokenRaw = tokens[tokens.length - 1] ?? ''
      const token = typeof tokenRaw === 'number' ? String(tokenRaw) : tokenRaw
      if (!isBarePrice(token) || !/^\d+$/.test(token)) continue
      integers.push(itemId)
      const shopRaw = tokens[tokens.length - 2] ?? ''
      const shop = expandShopLabel(typeof shopRaw === 'number' ? String(shopRaw) : shopRaw)
      const quotes = catalog.getScrapedPriceQuotes(itemId)
      const prices = labeledRecoverablePrices(shop, tokenRaw, {
        silverPriceBase: item.metrics.price?.base ?? null,
        knownSellCopper: knownSellCopperFromQuotes(quotes, item.sellPrice),
        vendorQuotes: quotes,
      })
      expect(prices[0]?.copper).toBeGreaterThan(0)
    }
    expect(integers.length).toBeGreaterThan(0)
  })
})