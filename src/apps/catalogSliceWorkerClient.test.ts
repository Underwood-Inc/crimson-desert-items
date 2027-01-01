import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { dropIncompleteAtToken } from '../molecules/search/parseSearchQuery.ts'
import { computeCatalogSliceSync } from '../plugs/sqlite/catalogSliceWorkerClient.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

describe('catalogSliceWorkerClient sync path', () => {
  const bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))

  test('listing and facet bundle match for sword search', () => {
    const facetQuery = { ...DEFAULT_QUERY, search: 'sword' }
    const searchText = dropIncompleteAtToken('sword', () => false)
    const result = computeCatalogSliceSync({
      bootstrap,
      facetQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery: facetQuery,
      deferredFacetSearchText: searchText,
    })
    expect(result.listing.visibleCount).toBeGreaterThan(0)
    expect(result.listing.rows.length).toBeGreaterThan(0)
    expect(result.facetBundle.query.search).toBe('sword')
    expect(result.facetBundle.context.filterOptions.category.length).toBeGreaterThan(1)
  })

  test('uses filtered item override when deferred facet query differs', () => {
    const facetQuery = { ...DEFAULT_QUERY, category: 'weapons' }
    const deferredFacetQuery = { ...facetQuery, rarity: 'Rare' }
    const searchText = dropIncompleteAtToken('', () => false)
    const result = computeCatalogSliceSync({
      bootstrap,
      facetQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery,
      deferredFacetSearchText: searchText,
    })
    expect(result.facetBundle.query.rarity).toBe('Rare')
    expect(result.listing.listedItems.length).toBeGreaterThan(0)
  })
})