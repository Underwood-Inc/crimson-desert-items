import { describe, expect, test } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { labeledRecoverablePrices } from '../molecules/catalog/recoverablePricing.ts'
import { recoverableSellLabelJustified } from '../molecules/catalog/recoverableTokenScale.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { expandShopLabel } from '../molecules/catalog/vendorPresentation.ts'
import { isBarePrice } from '../molecules/catalog/craftingCost.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

describe('recoverable sell labels', () => {
  test('only use Sell price when a sell quote matches the token', () => {
    const bad: string[] = []
    const rows = openNodeSqlite(dbPath).all<{ item_id: string }>(
      `SELECT item_id FROM item_sections WHERE title = 'Recoverable Items'`,
    )
    for (const { item_id: itemId } of rows) {
      const item = catalog.getItemDetail(itemId)
      if (!item) continue
      const section = item.sections.find((entry) => entry.title === 'Recoverable Items')
      if (!section) continue
      const token = section.lineTokens[section.lineTokens.length - 1] ?? ''
      if (!isBarePrice(token)) continue
      const shop = expandShopLabel(section.lineTokens[section.lineTokens.length - 2] ?? '')
      const quotes = catalog.getScrapedPriceQuotes(itemId)
      const knownSell = knownSellCopperFromQuotes(
        quotes,
        item.sellPrice,
        item.metrics.price?.base ?? null,
      )
      const prices = labeledRecoverablePrices(shop, token, {
        silverPriceBase: item.metrics.price?.base ?? null,
        vendorQuotes: quotes,
        knownSellCopper: knownSell,
      })
      const head = prices[0]?.label ?? ''
      if (head === 'Sell price' && !recoverableSellLabelJustified(token, knownSell)) {
        bad.push(itemId)
      }
      if (head === 'Sell price' && knownSell == null) bad.push(`${itemId}:no-sell`)
    }
    expect(bad).toEqual([])
  })
})