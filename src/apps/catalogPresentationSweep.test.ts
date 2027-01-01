import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))

function priceContext(itemId: string) {
  const item = catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  const scrapedQuotes = catalog.getScrapedPriceQuotes(itemId)
  return {
    scrapedQuotes,
    knownSellCopper: knownSellCopperFromQuotes(
      scrapedQuotes,
      item.sellPrice,
      item.metrics.price?.base ?? null,
    ),
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
  }
}

describe('catalog presentation sweep', () => {
  test('presents every stored Sold By section', () => {
    let presented = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      const soldBy = item?.sections.find((section) => section.title === 'Sold By')
      if (!soldBy) continue
      const view = presentSection(soldBy, priceContext(row.id))
      expect(view.entries.length).toBeGreaterThan(0)
      presented += 1
    }
    expect(presented).toBeGreaterThan(500)
  }, 120_000)

  test('presents Sold By sections across a broad item sample', () => {
    const sample = catalog
      .queryList({ ...DEFAULT_QUERY, category: 'weapons' })
      .concat(catalog.queryList({ ...DEFAULT_QUERY, category: 'consumables' }))
      .concat(catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }))
    let presented = 0
    const allItems = catalog.queryList(DEFAULT_QUERY)
    for (const row of [...sample, ...allItems]) {
      if (presented >= 400) break
      const item = catalog.getItemDetail(row.id)
      const soldBy = item?.sections.find((section) => section.title === 'Sold By')
      if (!soldBy) continue
      const view = presentSection(soldBy, priceContext(row.id))
      expect(view.entries.length).toBeGreaterThan(0)
      presented += 1
    }
    expect(presented).toBeGreaterThan(40)
  })

  test('builds refinement views for items with long refinement tables', () => {
    const candidates = catalog
      .queryList({ ...DEFAULT_QUERY, category: 'weapons' })
      .filter((row) => (catalog.getItemDetail(row.id)?.refinement.length ?? 0) > 8)
    let built = 0
    const armor = catalog.queryList({ ...DEFAULT_QUERY, category: 'armor' })
    for (const row of [...candidates, ...armor]) {
      if (built >= 120) break
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      expect(view.levels.length).toBeGreaterThan(0)
      built += 1
    }
    expect(built).toBeGreaterThan(15)
  })
})