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

describe('catalog detail mass render (integration)', () => {
  test('renders CatalogDetail for a broad sqlite sample without crashing', () => {
    const { catalog } = bootstrap
    const sample = [
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'weapons' }).slice(0, 80),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'armor' }).slice(0, 60),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'consumables' }).slice(0, 60),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }).slice(0, 60),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'mounts' }).slice(0, 40),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'abyss_gear' }).slice(0, 40),
    ]
    const seen = new Set<string>()
    let rendered = 0
    for (const row of sample) {
      if (seen.has(row.id)) continue
      seen.add(row.id)
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const { container, unmount } = render(
        <CatalogDetail
          item={item}
          metricsByKey={metricsByKey}
          categoryImageUrl={iconUrl(bootstrap.categoryImages[item.category] ?? null, '/')}
          refinementScrub={item.refinement.length > 4}
          showRefinementPathOverview={item.refinement.length > 6}
          materialIcon={(name) => catalog.iconForName(name)}
          materialItemId={(name) => catalog.itemIdForMaterialName(name)}
          assetBaseUrl="/"
          scrapedVendorQuotes={catalog.getScrapedPriceQuotes(item.id)}
          sellerReadableShops={catalog.getSellerReadableShops()}
          vendorShopAliases={catalog.getVendorShopAliases()}
          surface={rendered % 3 === 0 ? 'embedded' : 'float'}
          compareCompact={rendered % 5 === 0}
        />,
      )
      expect(container.textContent?.length ?? 0).toBeGreaterThan(10)
      unmount()
      rendered += 1
    }
    expect(rendered).toBeGreaterThan(250)
  }, 180_000)
})