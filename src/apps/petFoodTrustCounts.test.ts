import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import {
  buildTrustFoodLinesFromTrust,
  countTrustFoodEntries,
  expectedTrustFoodEntries,
  loadPetTrustDataset,
  petSlugFromItemId,
} from '../../scripts/lib/petTrustSections.mjs'
import { foodTrustPointsEntryCount, isFoodTrustSectionTitle } from '../molecules/catalog/compactListPresentation.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

const pets = loadPetTrustDataset()

function badgeEntryCount(section: Parameters<typeof presentSection>[0]) {
  const presented = presentSection(section)
  const title = section.title ?? ''
  if (isFoodTrustSectionTitle(title)) {
    return foodTrustPointsEntryCount(presented)
  }
  return presented.chips.length
}

const slugsWithTrust = (() => {
  const dbPath = fileURLToPath(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url))
  const db = new DatabaseSync(dbPath)
  return db
    .prepare(
      `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
    )
    .all()
    .map((row) => petSlugFromItemId(row.item_id))
    .filter((slug): slug is string => Boolean(slug && expectedTrustFoodEntries(pets[slug]?.trust).length > 0))
})()

describe('pet Food’s Trust Points counts', () => {
  test.each(slugsWithTrust.map((slug) => [slug] as const))('%s: sourced == database == rendered == badge', (slug) => {
    const itemId = `pet-${slug}`
    const pet = pets[slug]
    const sourcedCount = expectedTrustFoodEntries(pet.trust).length

    const item = catalog.getItemDetail(itemId)
    expect(item, `catalog item ${itemId}`).toBeTruthy()
    const section = item!.sections.find((entry) => isFoodTrustSectionTitle(entry.title ?? ''))
    expect(section, `food section on ${itemId}`).toBeTruthy()

    const dbTokens = section!.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token))
    const dbCount = countTrustFoodEntries(dbTokens)

    const presented = presentSection(section!)
    const renderedCount = presented.chips.length
    const badgeCount = badgeEntryCount(section!)

    expect(dbCount, `${slug} db pairs`).toBe(sourcedCount)
    expect(renderedCount, `${slug} rendered chips`).toBe(sourcedCount)
    expect(badgeCount, `${slug} badge`).toBe(sourcedCount)
    expect(buildTrustFoodLinesFromTrust(pet.trust).lines.length).toBe(sourcedCount * 2)
  })

  test('Coot: source row count (no baseline group expansion)', () => {
    const afterPairs = expectedTrustFoodEntries(pets.coot.trust).length
    const section = catalog.getItemDetail('pet-coot')!.sections.find((entry) =>
      isFoodTrustSectionTitle(entry.title ?? ''),
    )!
    const badgeCount = badgeEntryCount(section)
    expect(afterPairs).toBe(7)
    expect(badgeCount).toBe(7)
  })
})