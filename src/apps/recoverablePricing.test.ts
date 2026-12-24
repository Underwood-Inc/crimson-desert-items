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
    expect(prices).toEqual([{ label: 'Buyback price', copper: 151_000 }])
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
      copper: 500,
    })
    expect(recoverableTokenCopper('5')).toBe(500)
  })

  test('Demeniss Royal Guard Shield matches Ancient Shield sell + shop buyback labeling', () => {
    const item = catalog.getItemDetail('demeniss-royal-guard-shield')
    const quotes = catalog.getScrapedPriceQuotes('demeniss-royal-guard-shield')
    const ancientQuotes = catalog.getScrapedPriceQuotes('ancient-shield')
    const knownSell =
      knownSellCopperFromQuotes(quotes, item!.sellPrice) ??
      knownSellCopperFromQuotes(ancientQuotes, catalog.getItemDetail('ancient-shield')!.sellPrice)
    expect(knownSell).toBe(574)
    const shopVendor =
      quotes.find((q) => q.kind === 'vendor' && /demeniss equipment shop/i.test(q.label)) ??
      ancientQuotes.find((q) => q.kind === 'vendor' && /delesyia equipment shop/i.test(q.label))
    expect(shopVendor?.value).toBe(151_000)
    const section = item!.sections.find((s) => s.title === 'Recoverable Items')
    expect(section).toBeTruthy()
    const shopToken = section!.lineTokens.find((t) => /equipment shop/i.test(String(t)))
    const shop = shopToken ? expandShopLabel(String(shopToken)) : 'Demeniss Equipment Shop'
    const vendorQuotesForPresent = quotes.length > 0 ? quotes : ancientQuotes
    const presented = presentSection(section!, {
      recoverable: {
        silverPriceBase: item!.metrics.price?.base ?? null,
        vendorQuotes: vendorQuotesForPresent,
        knownSellCopper: knownSell,
      },
    })
    const vendorRows = presented.entries.filter((e) => e.kind === 'vendor')
    expect(vendorRows.length).toBeGreaterThan(0)
    const pricedRow =
      vendorRows.find((row) => row.kind === 'vendor' && row.prices?.some((p) => p.label === 'Buyback price')) ??
      vendorRows.find((row) => row.kind === 'vendor' && row.prices?.some((p) => p.label === 'Sell price'))
    const prices = pricedRow?.kind === 'vendor' ? pricedRow.prices : []
    expect(prices).toEqual(
      expect.arrayContaining([expect.objectContaining({ label: 'Buyback price', copper: 151_000 })]),
    )
    const ancientSection = catalog.getItemDetail('ancient-shield')!.sections.find(
      (s) => s.title === 'Recoverable Items',
    )
    const ancientPresented = presentSection(ancientSection!, {
      recoverable: {
        silverPriceBase: catalog.getItemDetail('ancient-shield')!.metrics.price?.base ?? null,
        vendorQuotes: ancientQuotes,
        knownSellCopper: knownSellCopperFromQuotes(
          ancientQuotes,
          catalog.getItemDetail('ancient-shield')!.sellPrice,
        ),
      },
    })
    const ancientPrices =
      ancientPresented.entries.find(
        (e) => e.kind === 'vendor' && e.prices?.some((p) => p.label === 'Buyback price'),
      )?.kind === 'vendor'
        ? (
            ancientPresented.entries.find(
              (e) => e.kind === 'vendor' && e.prices?.some((p) => p.label === 'Buyback price'),
            ) as { prices: Array<{ label: string; copper: number }> }
          ).prices
        : []
    expect(ancientPrices).toEqual(
      expect.arrayContaining([expect.objectContaining({ label: 'Buyback price', copper: 151_000 })]),
    )
    expect(recoverableSellLabelJustified('15.1', knownSell)).toBe(false)
  })
})