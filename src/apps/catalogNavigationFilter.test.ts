import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
import {
  NO_SLOT_SUBCATEGORY,
  queryPatchFromDrill,
} from '../molecules/catalog/catalogNavigationState.ts'
import { resolveCatalogListLevel } from '../molecules/catalog/catalogFilterState.ts'
import { listCatalog } from '../recipes/listCatalog.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import {
  buildCatalogLocationHash,
  parseCatalogRestoreFromLocation,
} from '../molecules/catalog/catalogUrlState.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))

function list(input: { query?: typeof DEFAULT_QUERY; drill?: typeof EMPTY_DRILL }) {
  return listCatalog({
    catalog: bootstrap.catalog,
    query: input.query ?? DEFAULT_QUERY,
    drill: input.drill ?? EMPTY_DRILL,
    metrics: bootstrap.metrics,
    meta: bootstrap.meta,
    categories: bootstrap.categories,
    allSubcategories: bootstrap.allSubcategories,
    rarities: bootstrap.rarities,
    tiers: bootstrap.tiers,
    characters: bootstrap.characters,
    categoryMetricCounts: bootstrap.categoryMetricCounts,
  })
}

describe('catalog drill ↔ query navigation', () => {
  test('abyss gear → No slot lists only abyss gear (209), not full catalog', () => {
    const query = { ...DEFAULT_QUERY, ...queryPatchFromDrill({
      category: 'abyss_gear',
      slot: '',
      itemType: null,
    }) }
    expect(query.category).toBe('abyss_gear')
    expect(query.subcategory).toBe(NO_SLOT_SUBCATEGORY)

    const listing = list({
      query,
      drill: { category: 'abyss_gear', slot: '', itemType: null },
    })
    expect(listing.level).toBe('items')
    expect(listing.listedItems.length).toBe(209)
    expect(listing.visibleCount).toBe(209)
    expect(listing.listedItems.every((item) => item.category === 'abyss_gear')).toBe(true)
  })

  test('dropdown category weapons skips slot grid but filters rows', () => {
    const query = { ...DEFAULT_QUERY, category: 'weapons' }
    expect(resolveCatalogListLevel(query, EMPTY_DRILL)).toBe('items')
    const listing = list({ query })
    expect(listing.listedItems.length).toBeGreaterThan(100)
    expect(listing.listedItems.every((item) => item.category === 'weapons')).toBe(true)
  })

  test('card drill into armor chest slot filters slot rows', () => {
    const query = {
      ...DEFAULT_QUERY,
      category: 'armor',
      subcategory: 'Chest Armor',
    }
    const listing = list({
      query,
      drill: { category: 'armor', slot: 'Chest Armor', itemType: null },
    })
    expect(listing.level).toBe('items')
    expect(listing.listedItems.length).toBeGreaterThan(50)
    expect(
      listing.listedItems.every(
        (item) => item.category === 'armor' && item.subcategory === 'Chest Armor',
      ),
    ).toBe(true)
  })

  test('materials No slot bucket matches null subcategory only', () => {
    const query = {
      ...DEFAULT_QUERY,
      category: 'materials',
      subcategory: NO_SLOT_SUBCATEGORY,
    }
    const listing = list({
      query,
      drill: { category: 'materials', slot: '', itemType: null },
    })
    expect(listing.listedItems.length).toBeGreaterThan(0)
    expect(
      listing.listedItems.every((item) => item.category === 'materials' && !item.subcategory?.trim()),
    ).toBe(true)
  })

  test('persists No slot in catalog URL hash', () => {
    const snapshot = {
      query: {
        ...DEFAULT_QUERY,
        category: 'abyss_gear',
        subcategory: NO_SLOT_SUBCATEGORY,
      },
      drill: { category: 'abyss_gear', slot: '', itemType: null },
      scrollY: 0,
      searchDraft: '',
    }
    const hash = buildCatalogLocationHash(snapshot)
    const restored = parseCatalogRestoreFromLocation(hash)
    expect(restored?.query.category).toBe('abyss_gear')
    expect(restored?.query.subcategory).toBe(NO_SLOT_SUBCATEGORY)
    expect(restored?.drill.slot).toBe('')
  })
})

describe('scraped NEW badge taxonomy', () => {
  test('no item subcategory equals NEW in sqlite', () => {
    const db = openNodeSqlite(dbPath)
    const row = db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM items WHERE subcategory IN ('NEW', 'HOT', 'UPDATED', 'ALL')`,
    )
    expect(row?.n).toBe(0)
  })
})