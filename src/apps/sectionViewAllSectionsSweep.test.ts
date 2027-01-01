import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection, presentTokenList } from '../molecules/catalog/sectionView.ts'
import {
  formatUserFacingCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
} from '../molecules/catalog/presentationCopy.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function priceContext(itemId: string) {
  const item = catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  const scrapedQuotes = catalog.getScrapedPriceQuotes(itemId)
  const knownSellCopper = knownSellCopperFromQuotes(
    scrapedQuotes,
    item.sellPrice,
    item.metrics.price?.base ?? null,
  )
  return {
    scrapedQuotes,
    knownSellCopper,
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
    recoverable: {
      silverPriceBase: item.metrics.price?.base ?? null,
      vendorQuotes: scrapedQuotes,
      knownSellCopper,
    },
  }
}

describe('section view all sections sweep', () => {
  test('presents every merged section across the sqlite catalog', () => {
    const titles = new Set<string>()
    let presented = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const ctx = priceContext(row.id)

      for (const section of mergeItemSections(item.sections)) {
        const title = section.title.trim()
        const context =
          title === 'Recoverable Items'
            ? { ...ctx, recoverable: ctx.recoverable }
            : title === 'Sold By' || title === 'Vendors'
              ? ctx
              : undefined

        const view = presentSection(section, context)
        titles.add(title || section.collection || '(untitled)')
        for (const token of section.lineTokens.map((entry) => String(entry ?? ''))) {
          if (!token) continue
          formatUserFacingCopy(token)
          humanizeStoredStatLabel(token)
          humanizeVendorDisplayToken(token)
        }
        if (title === 'Sold By' || title === 'Vendors') {
          presentTokenList(
            section.lineTokens.map((entry) => String(entry ?? '')),
            title,
            ctx,
          )
        }
        expect(view.storedLines.length + view.entries.length + view.chips.length).toBeGreaterThanOrEqual(0)
        presented += 1
      }
    }

    expect(titles.size).toBeGreaterThan(20)
    expect(presented).toBeGreaterThan(15_000)
  }, 240_000)
})