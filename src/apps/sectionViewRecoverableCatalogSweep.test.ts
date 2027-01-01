import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const CRAFTING_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function sectionContext(itemId: string) {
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

describe('section view recoverable and crafting sweep', () => {
  test('presents recoverable and crafting sections across the catalog', () => {
    let crafting = 0
    let recoverable = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const ctx = sectionContext(row.id)
      for (const section of mergeItemSections(item.sections)) {
        const title = section.title.trim()
        if (title === 'Recoverable Items') {
          const view = presentSection(section, { ...ctx, recoverable: ctx.recoverable })
          expect(view.entries.length + view.storedLines.length).toBeGreaterThan(0)
          recoverable += 1
        }
        if (CRAFTING_TITLES.has(title) || title === 'Crafting Recipe') {
          const view = presentSection(section, ctx)
          expect(view.entries.length + view.chips.length + view.storedLines.length).toBeGreaterThan(0)
          crafting += 1
        }
      }
    }

    expect(crafting).toBeGreaterThan(200)
    expect(recoverable).toBeGreaterThan(80)
  }, 180_000)
})