import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { dropIncompleteAtToken } from '../molecules/search/parseSearchQuery.ts'
import { buildCatalogFacetContext } from '../recipes/buildCatalogFacets.ts'
import { listCatalog } from '../recipes/listCatalog.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

/** Node experimental SQLite is slower than WASM in the browser; caps guard regressions. */
const NODE_COMMITTED_SEARCH_BUDGET_MS = 12_000
const NODE_FACET_ONLY_BUDGET_MS = 400

function timeMs(run: () => void): number {
  const start = performance.now()
  run()
  return performance.now() - start
}

describe('catalog search SQLite performance', () => {
  const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
  const bootstrap = loadCatalog(catalog)

  const queries = ['s', 'sw', 'swo', 'sword', 'magic scythe']

  test('warmup', () => {
    const search = 'sword'
    const query = { ...DEFAULT_QUERY, search }
    buildCatalogFacetContext({
      catalog: bootstrap.catalog,
      query,
      searchText: dropIncompleteAtToken(search, () => false),
      categories: bootstrap.categories,
      subcategories: bootstrap.catalog.listSubcategories(query.category),
      allSubcategories: bootstrap.allSubcategories,
      metrics: bootstrap.metrics,
      characters: bootstrap.characters,
      usableOnEquipment: bootstrap.usableOnEquipment,
      categoryImages: bootstrap.categoryImages,
      categoryImageUrl: () => null,
    })
  })

  for (const search of queries) {
    test(`committed search "${search}" stays within Node budget (${NODE_COMMITTED_SEARCH_BUDGET_MS}ms)`, () => {
      const query = { ...DEFAULT_QUERY, search }
      const searchText = dropIncompleteAtToken(search, () => false)

      const facetMs = timeMs(() => {
        buildCatalogFacetContext({
          catalog: bootstrap.catalog,
          query,
          searchText,
          categories: bootstrap.categories,
          subcategories: bootstrap.catalog.listSubcategories(query.category),
          allSubcategories: bootstrap.allSubcategories,
          metrics: bootstrap.metrics,
          characters: bootstrap.characters,
          usableOnEquipment: bootstrap.usableOnEquipment,
          categoryImages: bootstrap.categoryImages,
          categoryImageUrl: () => null,
        })
      })

      const listMs = timeMs(() => {
        listCatalog({
          catalog: bootstrap.catalog,
          query,
          drill: { category: null, slot: null, itemType: null },
          metrics: bootstrap.metrics,
          meta: bootstrap.meta,
          categories: bootstrap.categories,
          allSubcategories: bootstrap.allSubcategories,
          rarities: bootstrap.rarities,
          tiers: bootstrap.tiers,
          characters: bootstrap.characters,
          categoryMetricCounts: bootstrap.categoryMetricCounts,
        })
      })

      const facetOnlyMs = timeMs(() => {
        catalog.queryFacetSnapshot(query, searchText)
      })

      expect(facetOnlyMs).toBeLessThan(NODE_FACET_ONLY_BUDGET_MS)
      expect(facetMs + listMs).toBeLessThan(NODE_COMMITTED_SEARCH_BUDGET_MS)
    })
  }
})