import { describe, expect, test } from 'vitest'
import { priceDisplayFromCopper } from '../molecules/catalog/currency.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { shouldPresentStandaloneSellPrice } from '../molecules/catalog/standaloneSellDetail.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function detailContext(itemId: string) {
  const item = catalog.getItemDetail(itemId)
  expect(item).not.toBeNull()
  const merged = mergeItemSections(item!.sections)
  const sectionTitleSet = new Set(merged.map((entry) => entry.title.trim()))
  const scrapedQuotes = catalog.getScrapedPriceQuotes(itemId)
  const knownSellCopper = knownSellCopperFromQuotes(scrapedQuotes, item!.sellPrice)
  const recoverableSection = merged.find((entry) => entry.title.trim() === 'Recoverable Items')
  return { item: item!, merged, sectionTitleSet, scrapedQuotes, knownSellCopper, recoverableSection }
}

function sellPriceEntryCount(entries: { kind: string; prices?: { label: string }[] }[]): number {
  return entries.filter(
    (entry) =>
      entry.kind === 'vendor' &&
      entry.prices?.some((price) => /^sell price$/i.test(price.label)),
  ).length
}

describe('catalog detail standalone scraped sell', () => {
  test('Bluewake Sail, Fancy Meal, and Abalone need standalone sell rows', () => {
    for (const itemId of ['bluewake-sail', 'fancy-meal', 'abalone'] as const) {
      const ctx = detailContext(itemId)
      expect(ctx.knownSellCopper).not.toBeNull()
      expect(
        shouldPresentStandaloneSellPrice(
          ctx.item.flags.cannotSell,
          ctx.item.sellPrice,
          ctx.sectionTitleSet,
          ctx.knownSellCopper,
          ctx.recoverableSection,
        ),
      ).toBe(true)
    }
    expect(detailContext('bluewake-sail').knownSellCopper).toBe(15_200)
    expect(priceDisplayFromCopper(15_200).amountText).toBe('152')
    expect(detailContext('fancy-meal').knownSellCopper).toBe(1072)
    expect(priceDisplayFromCopper(1072).amountText).toBe('10.72')
    expect(detailContext('abalone').knownSellCopper).toBe(34)
  })

  test('Apollonia Elixir sell stays in Sold By only (not standalone detail chip)', () => {
    const ctx = detailContext('apollonias-elixir')
    expect(ctx.knownSellCopper).toBe(114)
    expect(
      shouldPresentStandaloneSellPrice(
        ctx.item.flags.cannotSell,
        ctx.item.sellPrice,
        ctx.sectionTitleSet,
        ctx.knownSellCopper,
        ctx.recoverableSection,
      ),
    ).toBe(false)
    const soldBy = ctx.merged.find((entry) => entry.title.trim() === 'Sold By')
    expect(soldBy).toBeTruthy()
    const presented = presentSection(soldBy!, {
      scrapedQuotes: ctx.scrapedQuotes,
      knownSellCopper: ctx.knownSellCopper,
      vendorFullLines: ctx.item.vendorLines,
    })
    expect(sellPriceEntryCount(presented.entries)).toBe(1)
    const vendorRows = presented.entries.filter((entry) => entry.kind === 'vendor')
    const sellRow = vendorRows.find((row) =>
      row.prices?.some((price) => /^sell price$/i.test(price.label) && price.copper === 114),
    )
    expect(sellRow).toBeTruthy()
    const vendorRow = vendorRows.find((row) =>
      row.prices?.some((price) => price.label === 'Buy from vendor' && price.copper === 300),
    )
    expect(vendorRow).toBeTruthy()
    expect(priceDisplayFromCopper(114).amountText).toBe('1.14')
  })
})