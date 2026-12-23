import { describe, expect, test } from 'vitest'
import { labeledRecoverablePrices } from '../molecules/catalog/recoverablePricing.ts'
import { recoverableTokenCopper, recoverableSellLabelJustified } from '../molecules/catalog/recoverableTokenScale.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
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
    expect(prices).toEqual([{ label: 'Buyback price', priceText: '1510', currency: 'silver' }])
  })

  test('Black Lion Earring shows token 5 as silver-scale 5, not 0.05', () => {
    const quotes = catalog.getScrapedPriceQuotes('black-lion-earring')
    const item = catalog.getItemDetail('black-lion-earring')
    expect(item).toBeTruthy()
    const prices = labeledRecoverablePrices('Demeniss Equipment Shop', '5', {
      silverPriceBase: item!.metrics.price?.base ?? null,
      knownSellCopper: knownSellCopperFromQuotes(
        quotes,
        item!.sellPrice,
        item!.metrics.price?.base ?? null,
      ),
      vendorQuotes: quotes,
    })
    expect(prices[0]).toEqual({
      label: 'Buyback price',
      priceText: '5',
      currency: 'silver',
    })
    expect(recoverableTokenCopper('5')).toBe(500)
  })

  test('Demeniss Royal Guard Shield matches Ancient Shield sell + shop buyback labeling', () => {
    const item = catalog.getItemDetail('demeniss-royal-guard-shield')
    const quotes = catalog.getScrapedPriceQuotes('demeniss-royal-guard-shield')
    const knownSell = knownSellCopperFromQuotes(quotes, item!.sellPrice)
    const shopVendor = quotes.find(
      (q) => q.kind === 'vendor' && /demeniss equipment shop/i.test(q.label),
    )
    expect(shopVendor?.value).toBe(151_000)
    const section = item!.sections.find((s) => s.title === 'Recoverable Items')
    expect(section).toBeTruthy()
    const shopToken = section!.lineTokens.find((t) => /equipment shop/i.test(t))
    const shop = shopToken ? expandShopLabel(shopToken) : 'Demeniss Equipment Shop'
    const presented = presentSection(section!, {
      recoverable: {
        silverPriceBase: item!.metrics.price?.base ?? null,
        vendorQuotes: quotes,
        knownSellCopper: knownSell,
      },
    })
    const vendorRows = presented.entries.filter((e) => e.kind === 'vendor')
    expect(vendorRows.length).toBeGreaterThan(0)
    const sellRow = vendorRows.find(
      (row) => row.kind === 'vendor' && row.seller === '' && row.shop === '',
    )
    expect(sellRow).toBeUndefined()
    const shopRow = vendorRows.find((row) => row.kind === 'vendor' && row.seller.length > 0)
    const prices = shopRow?.kind === 'vendor' ? shopRow.prices : []
    expect(prices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Buyback price', priceText: '1510' }),
      ]),
    )
    expect(recoverableSellLabelJustified('15.1', knownSell)).toBe(false)
  })
})