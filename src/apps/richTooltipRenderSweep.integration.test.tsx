/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { buildRichTooltipSections } from '../molecules/catalog/richTooltipSections.tsx'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { stubCatalogBrowserLayout } from './catalogIntegrationHarness.tsx'

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

let catalog: SqliteItemCatalog

beforeAll(() => {
  stubCatalogBrowserLayout()
  catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
})

afterEach(() => {
  cleanup()
})

describe('rich tooltip render sweep (integration)', () => {
  test('renders stored tooltip section nodes for a diverse sqlite sample', () => {
    const sample = [
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }).slice(0, 40),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'consumables' }).slice(0, 40),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'weapons' }).slice(0, 30),
    ]
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    let rendered = 0
    for (const row of sample) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const sections = buildRichTooltipSections(item, {
        assetBaseUrl: '/',
        scrapedVendorQuotes: catalog.getScrapedPriceQuotes(row.id),
        sellerReadableShops: shops,
        vendorShopAliases: aliases,
      })
      for (const section of sections) {
        if (section.kind !== 'node' || !section.node) continue
        const { container, unmount } = render(<>{section.node}</>)
        expect(container.textContent?.length ?? 0).toBeGreaterThan(0)
        unmount()
        rendered += 1
      }
    }
    expect(rendered).toBeGreaterThan(120)
  }, 180_000)
})