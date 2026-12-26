import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
import {
  applyBestInSlotToggle,
  applyMetricChange,
  hasActiveCatalogFilters,
  pickBestInSlotMetric,
  reconcileCatalogQuery,
  resolveCatalogListLevel,
} from '../molecules/catalog/catalogFilterState.ts'
import { listCatalog } from '../recipes/listCatalog.ts'
import { buildCatalogFacetContext } from '../recipes/buildCatalogFacets.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { iconUrl } from '../molecules/catalog/publicAssets.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const sqliteCatalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const bootstrap = loadCatalog(sqliteCatalog)

describe('catalog filter view mode', () => {
  test('shows the item table as soon as category or rarity filters are active', () => {
    expect(resolveCatalogListLevel(DEFAULT_QUERY, EMPTY_DRILL)).toBe('category')
  })

  test('lists weapons immediately when the category filter is weapons', () => {
    const query = { ...DEFAULT_QUERY, category: 'weapons' }
    const listing = listCatalog({
      catalog: bootstrap.catalog,
      query,
      drill: EMPTY_DRILL,
      metrics: bootstrap.metrics,
      meta: bootstrap.meta,
      categories: bootstrap.categories,
      allSubcategories: bootstrap.allSubcategories,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
      categoryMetricCounts: bootstrap.categoryMetricCounts,
    })
    expect(listing.level).toBe('items')
    expect(listing.groups).toEqual([])
    expect(listing.listedItems.length).toBeGreaterThan(100)
    expect(listing.listedItems.every((item) => item.category === 'weapons')).toBe(true)
    expect(hasActiveCatalogFilters(query)).toBe(true)
  })

  test('keeps the category overview for an unfiltered landing drill', () => {
    const listing = listCatalog({
      catalog: bootstrap.catalog,
      query: DEFAULT_QUERY,
      drill: EMPTY_DRILL,
      metrics: bootstrap.metrics,
      meta: bootstrap.meta,
      categories: bootstrap.categories,
      allSubcategories: bootstrap.allSubcategories,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
      categoryMetricCounts: bootstrap.categoryMetricCounts,
    })
    expect(listing.level).toBe('category')
    expect(listing.groups.length).toBeGreaterThan(5)
  })
})

describe('best in slot coordination', () => {
  test('auto-selects a populated metric when enabling best in slot with no metric', () => {
    const query = { ...DEFAULT_QUERY, category: 'weapons' }
    const filtered = bootstrap.catalog.queryList({ ...query, bestInSlot: false })
    const patch = applyBestInSlotToggle(query, true, filtered, bootstrap.metrics)
    expect(patch.bestInSlot).toBe(true)
    expect(patch.metricKey).toBeTruthy()
    expect(filtered.some((item) => item.metrics[patch.metricKey ?? ''] != null)).toBe(true)
  })

  test('turns off best in slot when metric is cleared', () => {
    const query = { ...DEFAULT_QUERY, category: 'weapons', metricKey: 'attack', bestInSlot: true }
    const patch = applyMetricChange('', query)
    expect(patch.bestInSlot).toBe(false)
    expect(patch.metricKey).toBe('')
  })

  test('finds no metric for consumables so best in slot stays disabled', () => {
    const query = { ...DEFAULT_QUERY, category: 'consumables' }
    const filtered = bootstrap.catalog.queryList({ ...query, bestInSlot: false })
    expect(pickBestInSlotMetric(filtered, bootstrap.metrics)).toBeNull()
    const snapshot = bootstrap.catalog.queryFacetSnapshot(query)
    const reconciled = reconcileCatalogQuery(
      { ...query, bestInSlot: true, metricKey: 'attack' },
      snapshot,
      filtered,
      bootstrap.metrics,
    )
    expect(reconciled.query.bestInSlot).toBe(false)
  })
})

describe('cross-filtered facets', () => {
  test('narrows categories when rarity is legendary', () => {
    const query = { ...DEFAULT_QUERY, rarity: 'Legendary' }
    const { context } = buildCatalogFacetContext({
      catalog: bootstrap.catalog,
      query,
      searchText: '',
      categories: bootstrap.categories,
      subcategories: bootstrap.catalog.listSubcategories(query.category),
      allSubcategories: bootstrap.allSubcategories,
      metrics: bootstrap.metrics,
      characters: bootstrap.characters,
      usableOnEquipment: bootstrap.usableOnEquipment,
      categoryImages: bootstrap.categoryImages,
      categoryImageUrl: (icon) => iconUrl(icon, ''),
    })
    const categoryValues = context.filterOptions.category.map((entry) => entry.value)
    expect(categoryValues).toContain('weapons')
    expect(categoryValues).toContain('armor')
    expect(categoryValues).not.toContain('consumables')
    expect(categoryValues).not.toContain('materials')
    expect(categoryValues).not.toContain('mounts')
    expect(categoryValues).not.toContain('pets')
    expect(categoryValues).not.toContain('ammunition')
    expect(categoryValues).not.toContain('tools')
  })

  test('magic scythe search returns Magic Scythe through FTS', () => {
    const query = { ...DEFAULT_QUERY, search: 'magic scythe' }
    const items = bootstrap.catalog.queryList(query)
    expect(items.some((item) => item.name === 'Magic Scythe')).toBe(true)
  })

  test('clears rarity when switching to a category without that rarity', () => {
    const query = { ...DEFAULT_QUERY, category: 'mounts', rarity: 'Legendary' }
    const filtered = bootstrap.catalog.queryList({ ...query, bestInSlot: false })
    expect(filtered.length).toBe(0)
    const snapshot = bootstrap.catalog.queryFacetSnapshot(query)
    const reconciled = reconcileCatalogQuery(query, snapshot, filtered, bootstrap.metrics)
    expect(reconciled.query.rarity).toBe('all')
    expect(reconciled.notes.length).toBeGreaterThan(0)
  })
})