import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('item catalog API sweep', () => {
  test('exercises list helpers and facet snapshots from sqlite', () => {
    const slotIcons = catalog.listSlotIcons()
    const typeIcons = catalog.listItemTypeIcons()
    expect(Object.keys(slotIcons).length).toBeGreaterThan(5)
    expect(Object.keys(typeIcons).length).toBeGreaterThan(5)

    for (const category of catalog.listCategories()) {
      const subs = catalog.listSubcategories(category)
      expect(Array.isArray(subs)).toBe(true)
      catalog.queryList({ ...DEFAULT_QUERY, category })
      catalog.queryFacetSnapshot({ ...DEFAULT_QUERY, category })
    }

    expect(catalog.listRarities().length).toBeGreaterThan(3)
    expect(catalog.listTiers().length).toBeGreaterThan(0)
    expect(catalog.listCharacters().length).toBeGreaterThan(2)
    expect(catalog.listUsableOnEquipment().length).toBeGreaterThan(0)

    const crafting = catalog.listCraftingCatalog()
    expect(crafting.recipes.length).toBeGreaterThan(50)
    expect(crafting.items.length).toBeGreaterThan(100)
    for (const priced of crafting.items.slice(0, 200)) {
      catalog.iconForName(priced.name)
      catalog.getItemDetail(priced.id)
    }
    for (const recipe of crafting.recipes.slice(0, 120)) {
      catalog.getItemDetail(recipe.itemId)
    }
    for (const alt of crafting.alternatives.slice(0, 80)) {
      for (const name of alt.names) {
        catalog.iconForName(name)
        catalog.itemIdForMaterialName(name)
      }
    }

    const mixed = catalog.queryFacetSnapshot({
      ...DEFAULT_QUERY,
      search: '@weapons legendary',
      category: 'weapons',
      dlc: 'base',
      sortKey: 'attack',
      metricKey: 'attack',
      sortDirection: 'desc',
      valueSource: 'max',
    })
    expect(mixed.totalMatching).toBeGreaterThan(0)

    let quotes = 0
    for (const row of catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }).slice(0, 200)) {
      quotes += catalog.getScrapedPriceQuotes(row.id).length
    }
    expect(quotes).toBeGreaterThan(0)

    expect(catalog.queryList({ ...DEFAULT_QUERY, bestInSlot: true, metricKey: '' })).toEqual([])
    const baseSorted = catalog.queryList({
      ...DEFAULT_QUERY,
      category: 'weapons',
      metricKey: 'defense',
      sortKey: 'defense',
      sortDirection: 'asc',
      valueSource: 'base',
    })
    expect(baseSorted.length).toBeGreaterThan(10)
    const dlcOnly = catalog.queryList({ ...DEFAULT_QUERY, dlc: 'dlc' })
    expect(dlcOnly.some((row) => row.isDlc)).toBe(true)
  }, 120_000)
})