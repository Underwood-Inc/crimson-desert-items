import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { isFoodTrustSectionTitle } from '../molecules/catalog/compactListPresentation.ts'
import {
  buildTrustFoodLinesFromTrust,
  derivedFavoriteFoodEntries,
  expectedTrustFoodEntries,
  loadPetTrustDataset,
  metadataFavoriteEntry,
  parseTrustFoodLineTokens,
  petSlugFromItemId,
  trustFoodFavoritePointsTier,
  trustFoodRowKey,
} from '../../scripts/lib/petTrustSections.mjs'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

const pets = loadPetTrustDataset()

function countMultiset(entries: Array<{ name: string; points: number }>) {
  const map = new Map<string, number>()
  for (const row of entries) {
    const key = trustFoodRowKey(row)
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  return map
}

function multisetEqual(a: Map<string, number>, b: Map<string, number>): boolean {
  if (a.size !== b.size) return false
  for (const [key, count] of a) {
    if (b.get(key) !== count) return false
  }
  return true
}

const petSlugsWithFoodSection = (() => {
  const dbPath = fileURLToPath(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url))
  const db = new DatabaseSync(dbPath)
  const rows = db
    .prepare(
      `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
    )
    .all() as Array<{ item_id: string }>
  return rows.map((row) => petSlugFromItemId(row.item_id)).filter(Boolean) as string[]
})()

function favoritesFromDbLinks(
  rows: Array<{ name: string; points: number }>,
  links: string[],
): Array<{ name: string; points: number }> {
  return rows.filter((_, index) => links[index] === 'favorite')
}

describe('pet Food’s Trust Points match CrimsonDB source (121 pets)', () => {
  expect(petSlugsWithFoodSection.length).toBe(121)

  test.each(petSlugsWithFoodSection.map((slug) => [slug] as const))(
    '%s: rows, points, favorites, and no extra duplicates',
    (slug) => {
      const itemId = `pet-${slug}`
      const pet = pets[slug]
      if (!pet?.trust) {
        expect(slug, 'pet without CrimsonDB trust scrape').toBe('abyss-heuklang')
        return
      }

      const expected = expectedTrustFoodEntries(pet!.trust!)
      const { lines: sourcedLines, links: sourcedLinks } = buildTrustFoodLinesFromTrust(pet!.trust!)

      const item = catalog.getItemDetail(itemId)
      expect(item, itemId).toBeTruthy()
      const section = item!.sections.find((entry) => isFoodTrustSectionTitle(entry.title ?? ''))
      expect(section, `food section ${itemId}`).toBeTruthy()

      const dbTokens = section!.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token))
      const dbRows = parseTrustFoodLineTokens(dbTokens)
      const dbLinks = section!.links.map((link) => link.trim())

      expect(dbRows, `${slug} database rows`).toEqual(expected.map((row) => ({ name: row.name, points: row.points })))
      expect(sourcedLines).toEqual(dbTokens)
      expect(dbLinks, `${slug} favorite links`).toEqual(sourcedLinks)

      const expectedMultiset = countMultiset(expected.map((r) => ({ name: r.name, points: r.points })))
      const dbMultiset = countMultiset(dbRows)
      expect(multisetEqual(dbMultiset, expectedMultiset), `${slug} duplicate rows vs source`).toBe(true)

      const derived = derivedFavoriteFoodEntries(pet!.trust!)
      const displayedFavorites = favoritesFromDbLinks(dbRows, dbLinks)
      expect(displayedFavorites, `${slug} displayed favorites`).toEqual(
        derived.map((r) => ({ name: r.name, points: r.points })),
      )

      const tier = trustFoodFavoritePointsTier(pet!.trust!)
      for (const row of derived) {
        expect(row.points, `${slug} favorite tier`).toBe(tier)
      }
    },
  )
})

describe('pet Food’s Trust Points source snapshots', () => {
  test('coot: group headers only; favorites at +35 tier', () => {
    const expected = expectedTrustFoodEntries(pets.coot.trust)
    expect(expected.map((r) => `${r.name} +${r.points}${r.favorite ? ' (fav)' : ''}`)).toEqual([
      'Ricefish +40',
      'Small Blackbrow Bleak +40',
      'Insect +35 (fav)',
      'Small Minnow +35 (fav)',
      'Small Spirlin +35 (fav)',
      'Small Gudgeon +35 (fav)',
      'Small Rasbora +35 (fav)',
    ])
    expect(metadataFavoriteEntry(pets.coot.trust)).toEqual({ name: 'Golden Apple', points: 100 })
  })

  test('boarhound: favorites are +10 food groups, not metadata Lean Bird Meat +35', () => {
    const derived = derivedFavoriteFoodEntries(pets.boarhound.trust)
    expect(trustFoodFavoritePointsTier(pets.boarhound.trust)).toBe(10)
    expect(derived.map((r) => r.name).sort()).toEqual([
      'Bird Meat',
      'Dairy Product',
      'Fruit',
      'Meat',
      'Vegetable',
    ])
    expect(metadataFavoriteEntry(pets.boarhound.trust)).toEqual({ name: 'Lean Bird Meat', points: 35 })
  })

  test('baby-dalmatian: Meat group +10 is favorite tier, not metadata Fine Meat +35', () => {
    const derived = derivedFavoriteFoodEntries(pets['baby-dalmatian'].trust)
    expect(derived.some((r) => r.name === 'Meat' && r.points === 10)).toBe(true)
    expect(derived.some((r) => r.name === 'Fine Meat')).toBe(false)
    expect(metadataFavoriteEntry(pets['baby-dalmatian'].trust)?.name).toBe('Fine Meat')
  })
})