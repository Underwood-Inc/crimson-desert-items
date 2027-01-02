import { describe, expect, test } from 'vitest'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import {
  buildTrustFoodLines,
  collectTrustGroupLabels,
  countTrustFoodEntries,
  loadPetFoodTrustSectionBaseline,
  loadPetTrustDataset,
} from '../../scripts/lib/petTrustSections.mjs'
import { foodTrustPointsEntryCount, isFoodTrustSectionTitle } from '../molecules/catalog/compactListPresentation.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

const pets = loadPetTrustDataset()
const baseline = loadPetFoodTrustSectionBaseline()
const groupLabels = collectTrustGroupLabels(pets)

function badgeEntryCount(section: Parameters<typeof presentSection>[0]) {
  const presented = presentSection(section)
  const title = section.title ?? ''
  if (isFoodTrustSectionTitle(title)) {
    return foodTrustPointsEntryCount(presented)
  }
  return presented.chips.length
}

describe('pet Food’s Trust Points counts', () => {
  const withTrust = Object.entries(pets).filter(([slug, pet]) => {
    if ((pet.trust?.items?.length ?? 0) === 0) return false
    return baseline.has(`pet-${slug}`)
  })

  test.each(withTrust.map(([slug]) => [slug] as const))('%s: sourced == database == rendered == badge', (slug) => {
    const itemId = `pet-${slug}`
    const pet = pets[slug]
    const baseSection = baseline.get(itemId)
    expect(baseSection?.lines?.length, `${itemId} missing food-trust baseline`).toBeGreaterThan(0)

    const sourcedLines = buildTrustFoodLines(baseSection.lines, pet.trust, groupLabels)
    const sourcedCount = countTrustFoodEntries(sourcedLines)

    const item = catalog.getItemDetail(itemId)
    expect(item, `catalog item ${itemId}`).toBeTruthy()
    const section = item!.sections.find((entry) => isFoodTrustSectionTitle(entry.title ?? ''))
    expect(section, `food section on ${itemId}`).toBeTruthy()

    const dbTokens = section!.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token))
    const dbCount = countTrustFoodEntries(dbTokens)

    const presented = presentSection(section!)
    const renderedCount = foodTrustPointsEntryCount(presented)
    const badgeCount = badgeEntryCount(section!)

    expect(dbCount, `${slug} db pairs`).toBe(sourcedCount)
    expect(renderedCount, `${slug} rendered chips`).toBe(sourcedCount)
    expect(badgeCount, `${slug} badge`).toBe(sourcedCount)
  })

  test('Coot: before/after entry totals (badge used to double-count chips)', () => {
    const itemId = 'pet-coot'
    const base = baseline.get(itemId)!
    const beforePairs = countTrustFoodEntries(base.lines)
    const beforeTokens = base.lines.length
    const beforeBadgeIfDoubled = beforePairs * 2

    const afterLines = buildTrustFoodLines(base.lines, pets.coot.trust, groupLabels)
    const afterPairs = countTrustFoodEntries(afterLines)

    const section = catalog.getItemDetail(itemId)!.sections.find((entry) =>
      isFoodTrustSectionTitle(entry.title ?? ''),
    )!
    const badgeCount = badgeEntryCount(section)

    expect(beforeTokens).toBe(182)
    expect(beforePairs).toBe(91)
    expect(beforeBadgeIfDoubled).toBe(182)
    expect(afterPairs).toBe(89)
    expect(badgeCount).toBe(89)
  })
})