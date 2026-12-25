import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import {
  CATEGORY_AT_ALIASES,
  VIRTUAL_AT_TAGS,
  buildAtFacets,
  facetMatchesExactly,
  suggestAtFacets,
} from '../molecules/search/searchAtTaxonomy.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

const facetInput = {
  categories: catalog.listCategories(),
  subcategories: catalog.listSubcategories('all'),
  metrics: catalog.listMetrics().slice(0, 5),
  rarities: ['Legendary', 'Epic'],
  tiers: ['T1', 'T5'],
  characters: ['Kliff'],
}

describe('search @-taxonomy facets', () => {
  test('exposes category aliases and virtual tags in autocomplete', () => {
    const facets = buildAtFacets(facetInput)
    expect(suggestAtFacets(facets, 'wea')[0]?.insertText).toBe('@weapons')
    expect(suggestAtFacets(facets, 'mat')[0]?.insertText).toBe('@materials')
    expect(suggestAtFacets(facets, 'fish')[0]?.label).toBe('Fish')
    expect(suggestAtFacets(facets, 'food')[0]?.label).toBe('Food (consumables)')
    expect(suggestAtFacets(facets, 'pot').some((s) => s.label.includes('Potions'))).toBe(true)
    expect(facetMatchesExactly(facets, 'mount')).toBe(true)
    expect(facetMatchesExactly(facets, 'fishing')).toBe(true)
  })

  test('every category alias resolves to a real category key', () => {
    const keys = new Set(catalog.listCategories())
    for (const target of new Set(Object.values(CATEGORY_AT_ALIASES))) {
      expect(keys.has(target)).toBe(true)
    }
  })

  test('virtual tag alias lists are unique when normalized', () => {
    const seen = new Set<string>()
    for (const tag of VIRTUAL_AT_TAGS) {
      for (const alias of tag.aliases) {
        const key = alias.toLowerCase().replace(/[^a-z0-9]+/g, '')
        expect(seen.has(key)).toBe(false)
        seen.add(key)
      }
    }
  })
})

describe('search @-tags against SQLite', () => {
  const q = () => ({ ...DEFAULT_QUERY })

  test('@materials and @material match the materials category', () => {
    const direct = catalog.queryList({ ...q(), search: '@materials' })
    const alias = catalog.queryList({ ...q(), search: '@material' })
    expect(direct.length).toBe(1807)
    expect(alias).toEqual(direct)
    expect(direct.every((row) => row.category === 'materials')).toBe(true)
  })

  test('@fish returns Fish subcategory items including raw catches in materials', () => {
    const fish = catalog.queryList({ ...q(), search: '@fish' })
    expect(fish.length).toBeGreaterThan(50)
    expect(fish.every((row) => row.subcategory === 'Fish')).toBe(true)
    expect(fish.some((row) => row.name === 'Bass' && row.category === 'materials')).toBe(true)
    expect(fish.some((row) => row.category === 'consumables')).toBe(true)
  })

  test('@fish combined with text narrows fish results', () => {
    const combined = catalog.queryList({ ...q(), search: '@fish bass' })
    expect(combined.length).toBeGreaterThan(0)
    expect(combined.every((row) => row.subcategory === 'Fish')).toBe(true)
    expect(combined.some((row) => /bass/i.test(row.name))).toBe(true)
  })

  test('@food excludes alchemy consumables but includes plain food', () => {
    const food = catalog.queryList({ ...q(), search: '@food' })
    const potions = catalog.queryList({ ...q(), search: '@potions' })
    expect(food.length).toBeGreaterThan(500)
    expect(food.every((row) => row.category === 'consumables')).toBe(true)
    expect(food.every((row) => row.subcategory !== 'Alchemy')).toBe(true)
    expect(potions.every((row) => row.category === 'consumables' && row.subcategory === 'Alchemy')).toBe(
      true,
    )
    expect(potions.length).toBe(72)
  })

  test('@recipes and @quest match naming and quest reward flags', () => {
    const recipes = catalog.queryList({ ...q(), search: '@recipes' })
    expect(recipes.length).toBeGreaterThan(50)
    expect(recipes.every((row) => row.name.toLowerCase().startsWith('recipe:'))).toBe(true)

    const quests = catalog.queryList({ ...q(), search: '@quest' })
    expect(quests.length).toBe(528)
    expect(quests.every((row) => row.isQuestReward)).toBe(true)
  })

  test('@fishing lists fishing rods in tools', () => {
    const gear = catalog.queryList({ ...q(), search: '@fishing' })
    expect(gear.length).toBe(4)
    expect(gear.every((row) => row.category === 'tools' && row.subcategory === 'Fishing Rod')).toBe(true)
  })
})