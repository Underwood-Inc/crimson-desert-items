/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { iconUrl } from '../molecules/catalog/publicAssets.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { CatalogDetail } from '../views/containers/CatalogDetail.tsx'
import { stubCatalogBrowserLayout } from './catalogIntegrationHarness.tsx'

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

let bootstrap: ReturnType<typeof loadCatalog>
let metricsByKey: Map<string, (typeof bootstrap.metrics)[number]>

beforeAll(() => {
  stubCatalogBrowserLayout()
  bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))
  metricsByKey = new Map(bootstrap.metrics.map((metric) => [metric.key, metric]))
})

afterEach(() => {
  cleanup()
})

describe('catalog detail refinement sweep (integration)', () => {
  test('renders refinement gauge and path overview for items with long tables', () => {
    const candidates = bootstrap.catalog
      .queryList({ ...DEFAULT_QUERY, category: 'weapons' })
      .filter((row) => (bootstrap.catalog.getItemDetail(row.id)?.refinement.length ?? 0) > 6)
    let rendered = 0
    for (const row of candidates) {
      if (rendered >= 160) break
      const item = bootstrap.catalog.getItemDetail(row.id)
      if (!item) continue
      const { container, unmount } = render(
        <CatalogDetail
          item={item}
          metricsByKey={metricsByKey}
          categoryImageUrl={iconUrl(bootstrap.categoryImages[item.category] ?? null, '/')}
          refinementScrub
          showRefinementPathOverview
          materialIcon={(name) => bootstrap.catalog.iconForName(name)}
          materialItemId={(name) => bootstrap.catalog.itemIdForMaterialName(name)}
          assetBaseUrl="/"
          scrapedVendorQuotes={bootstrap.catalog.getScrapedPriceQuotes(item.id)}
          sellerReadableShops={bootstrap.catalog.getSellerReadableShops()}
          vendorShopAliases={bootstrap.catalog.getVendorShopAliases()}
        />,
      )
      expect(container.textContent?.toLowerCase()).toContain('refinement')
      unmount()
      rendered += 1
    }
    expect(rendered).toBeGreaterThan(40)
  }, 180_000)
})