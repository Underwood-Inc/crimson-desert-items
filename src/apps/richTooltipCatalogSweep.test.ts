import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { buildRichTooltipSections } from '../molecules/catalog/richTooltipSections.tsx'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('rich tooltip catalog sweep', () => {
  test('builds tooltip sections for catalog items with vendor and acquisition context', () => {
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    let built = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const scrapedVendorQuotes = catalog.getScrapedPriceQuotes(row.id)
      const sections = buildRichTooltipSections(item, {
        assetBaseUrl: '/',
        scrapedVendorQuotes,
        sellerReadableShops: shops,
        vendorShopAliases: aliases,
      })
      expect(sections.length).toBeGreaterThan(0)
      built += 1
    }

    expect(built).toBeGreaterThan(7_000)
  }, 180_000)
})