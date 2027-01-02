import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { buildCatalogFacetContext } from '../recipes/buildCatalogFacets.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { iconUrl } from '../molecules/catalog/publicAssets.ts'
import {
  buildCatalogLocationHash,
  parseCatalogRestoreFromLocation,
} from '../molecules/catalog/catalogUrlState.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const bootstrap = loadCatalog(catalog)

describe('abyss gear usable_on SQLite', () => {
  test('persists 208 items with compatibility and leaves Solar Transference unknown', () => {
    const db = openNodeSqlite(dbPath)
    const rowCount = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM item_usable_on')?.n
    expect(rowCount).toBe(360)

    const populated = db.get<{ n: number }>(
      `SELECT COUNT(DISTINCT item_id) AS n FROM item_usable_on`,
    )?.n
    expect(populated).toBe(208)

    const solar = catalog.getItemDetail('solar-transference')
    expect(solar?.usableOn).toBeNull()

    const abyssbane = catalog.getItemDetail('abyssbane-i')
    expect(abyssbane?.usableOn).toEqual(['Footwear', 'Gloves', 'Weapons'])
  })
})

describe('abyss usable_on catalog filtering', () => {
  function facetFor(query: typeof DEFAULT_QUERY) {
    return buildCatalogFacetContext({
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
  }

  test('filters Abyss Gear by Armor and Ranged Weapons', () => {
    const base = { ...DEFAULT_QUERY, category: 'abyss_gear', subcategory: '__no_slot__' }
    const armorQuery = { ...base, usableOn: 'Armor' }
    const armorItems = bootstrap.catalog.queryList(armorQuery)
    expect(armorItems.length).toBeGreaterThan(0)
    expect(armorItems.every((item) => item.usableOn?.includes('Armor'))).toBe(true)

    const rangedQuery = { ...base, usableOn: 'Ranged Weapons' }
    const rangedItems = bootstrap.catalog.queryList(rangedQuery)
    expect(rangedItems).toHaveLength(7)
    expect(rangedItems.every((item) => item.usableOn?.includes('Ranged Weapons'))).toBe(true)
  })

  test('usable_on facet options hide outside abyss gear slices', () => {
    const abyss = facetFor({
      ...DEFAULT_QUERY,
      category: 'abyss_gear',
      subcategory: '__no_slot__',
    })
    expect(abyss.context.filterOptions.usableOn.length).toBeGreaterThan(1)

    const weapons = facetFor({ ...DEFAULT_QUERY, category: 'weapons' })
    expect(weapons.context.filterOptions.usableOn).toEqual([
      { value: 'all', label: expect.stringContaining('All equipment') },
    ])
  })

  test('round-trips usableOn in catalog URL hash', () => {
    const query = {
      ...DEFAULT_QUERY,
      category: 'abyss_gear',
      subcategory: '__no_slot__',
      usableOn: 'Shields',
    }
    const hash = buildCatalogLocationHash({
      query,
      drill: { category: 'abyss_gear', slot: '', itemType: null },
      scrollY: 0,
      searchDraft: '',
    })
    const restored = parseCatalogRestoreFromLocation(hash)
    expect(restored?.query.usableOn).toBe('Shields')
    expect(restored?.query.category).toBe('abyss_gear')
  })
})