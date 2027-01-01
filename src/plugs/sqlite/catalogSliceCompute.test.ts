import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../../molecules/catalog/queryItems.ts'
import { loadCatalog } from '../../recipes/loadCatalog.ts'
import { SqliteItemCatalog } from './itemCatalog.ts'
import { openNodeSqlite } from './nodeSqlite.ts'
import { computeCatalogSliceFromBootstrap } from './catalogSliceCompute.ts'

const dbPath = new URL('../../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))

describe('computeCatalogSliceFromBootstrap', () => {
  test('search "s" yields item-level table, not category groups', () => {
    const searchQuery = { ...DEFAULT_QUERY, search: 's' }
    const { listing } = computeCatalogSliceFromBootstrap({
      bootstrap,
      facetQuery: searchQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery: searchQuery,
      deferredFacetSearchText: 's',
    })
    expect(listing.level).toBe('items')
    expect(listing.rows.length).toBeGreaterThan(100)
    expect(listing.visibleCount).toBeGreaterThan(0)
    expect(listing.groups).toHaveLength(0)
  })

  test('deferred facet query can lag listing query while search is committed', () => {
    const listingQuery = { ...DEFAULT_QUERY, search: 'sword' }
    const deferredQuery = { ...DEFAULT_QUERY, search: '' }
    const { listing, facetBundle } = computeCatalogSliceFromBootstrap({
      bootstrap,
      facetQuery: listingQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery: deferredQuery,
      deferredFacetSearchText: '',
    })
    expect(listing.level).toBe('items')
    expect(listing.visibleCount).toBeGreaterThan(0)
    expect(facetBundle.query.search).toBe('')
  })
})