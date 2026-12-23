import { describe, expect, test } from 'vitest'
import { labeledRecoverablePrices } from '../molecules/catalog/recoverablePricing.ts'
import { recoverableTokenCopper, recoverableSellLabelJustified } from '../molecules/catalog/recoverableTokenScale.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { vendorCopperForShop } from '../molecules/catalog/recoverableTokenScale.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { expandShopLabel } from '../molecules/catalog/vendorPresentation.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

describe('recoverable pricing labels', () => {
  test('labels Ancient Shield recoverable token as sell when it matches scraped sell', () => {
    const prices = labeledRecoverablePrices('Delesyia Equipment Shop', '15.1', {
      silverPriceBase: 1510,
      knownSellCopper: 1510,
      vendorQuotes: [
        {
          value: 151_000,
          text: '151000',
          label: 'Delesyia Equipment Shop',
          currency: 'copper',
          kind: 'vendor',
        },
      ],
    })
    expect(prices).toEqual([
      { label: 'Sell price', priceText: '15.1', currency: 'silver' },
      { label: 'Vendor purchase price', priceText: '1510', currency: 'silver' },
    ])
  })

  test('Black Lion Earring shows token 5 as silver-scale 5, not 0.05', () => {
    const quotes = catalog.getScrapedPriceQuotes('black-lion-earring')
    const item = catalog.getItemDetail('black-lion-earring')
    expect(item).toBeTruthy()
    const prices = labeledRecoverablePrices('Demeniss Equipment Shop', '5', {
      silverPriceBase: item!.metrics.price?.base ?? null,
      knownSellCopper: knownSellCopperFromQuotes(quotes, item!.sellPrice),
      vendorQuotes: quotes,
    })
    expect(prices[0]).toEqual({
      label: 'Recoverable price',
      priceText: '5',
      currency: 'silver',
    })
    expect(recoverableTokenCopper('5')).toBe(500)
  })

  test('Demeniss Royal Guard Shield uses Sell price for 15.1 without scraped sell when vendor scale matches', () => {
    const item = catalog.getItemDetail('demeniss-royal-guard-shield')
    const quotes = catalog.getScrapedPriceQuotes('demeniss-royal-guard-shield')
    const section = item!.sections.find((s) => s.title === 'Recoverable Items')
    expect(section).toBeTruthy()
    const tokens = section!.lineTokens
    const priceToken = tokens.find((t) => t === '15.1')
    const shopToken = tokens.find((t) => /equipment shop/i.test(t) || /Equipment/.test(t))
    const shop = shopToken ? expandShopLabel(shopToken) : ''
    const presented = presentSection(section!, {
      recoverable: {
        silverPriceBase: item!.metrics.price?.base ?? null,
        vendorQuotes: quotes,
        knownSellCopper: knownSellCopperFromQuotes(quotes, item!.sellPrice),
      },
    })
    const vendorRows = presented.entries.filter((e) => e.kind === 'vendor')
    expect(vendorRows.length).toBeGreaterThan(0)
    const prices = vendorRows[0]?.kind === 'vendor' ? vendorRows[0].prices : []
    expect(prices?.[0]?.label).toBe('Sell price')
    expect(priceToken).toBe('15.1')
    expect(
      recoverableSellLabelJustified(
        '15.1',
        knownSellCopperFromQuotes(quotes, item!.sellPrice),
        vendorCopperForShop(shop, quotes),
        item!.metrics.price?.base ?? null,
      ),
    ).toBe(true)
  })
})