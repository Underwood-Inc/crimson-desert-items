import { describe, expect, test } from 'vitest'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { countTrustFoodEntries, petSlugFromItemId } from '../../scripts/lib/petTrustSections.mjs'
import { loadPetFoodTrustLivePages } from '../../scripts/lib/petFoodTrustLiveApply.mjs'
import { resolveLiveCapture } from '../../scripts/lib/petFoodTrustResolve.mjs'
import { buildItemLookup, loadGameItemKeys } from '../../scripts/lib/catalogItemIntegrity.mjs'
import { foodTrustPointsEntryCount, isFoodTrustSectionTitle } from '../molecules/catalog/compactListPresentation.ts'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

const livePages = loadPetFoodTrustLivePages()
const countsLookupDb = new DatabaseSync(
  fileURLToPath(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url)),
)
const countsLookup = {
  gameKeys: loadGameItemKeys(),
  ...buildItemLookup(countsLookupDb),
}

function badgeEntryCount(section: Parameters<typeof presentSection>[0]) {
  const presented = presentSection(section)
  const title = section.title ?? ''
  if (isFoodTrustSectionTitle(title)) {
    return foodTrustPointsEntryCount(presented)
  }
  return presented.chips.length
}

const slugs = (() => {
  const db = new DatabaseSync(
    fileURLToPath(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url)),
  )
  return db
    .prepare(
      `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
    )
    .all()
    .map((r) => petSlugFromItemId(r.item_id))
    .filter(Boolean) as string[]
})()

describe('pet Food’s Trust Points counts', () => {
  test.each(slugs.map((slug) => [slug] as const))('%s: live capture == database == rendered == badge', (slug) => {
    const capture = livePages[slug]
    expect(capture?.foods?.length, `${slug} live foods`).toBeGreaterThan(0)
    const expectedCount = resolveLiveCapture(capture, countsLookup.gameKeys, countsLookup.itemsById, countsLookup.byName)
      .foods.length

    const itemId = `pet-${slug}`
    const item = catalog.getItemDetail(itemId)
    expect(item, `catalog item ${itemId}`).toBeTruthy()
    const section = item!.sections.find((entry) => isFoodTrustSectionTitle(entry.title ?? ''))
    expect(section, `food section on ${itemId}`).toBeTruthy()

    const dbTokens = section!.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token))
    const dbCount = countTrustFoodEntries(dbTokens)

    const presented = presentSection(section!)
    const renderedCount = foodTrustPointsEntryCount(presented)
    const badgeCount = badgeEntryCount(section!)

    expect(dbCount, `${slug} db pairs`).toBe(expectedCount)
    expect(renderedCount, `${slug} rendered chips`).toBe(expectedCount)
    expect(badgeCount, `${slug} badge`).toBe(expectedCount)
  })

  test('Coot: 88 live foods (header Golden Apple favorite not a food row)', () => {
    const section = catalog.getItemDetail('pet-coot')!.sections.find((entry) =>
      isFoodTrustSectionTitle(entry.title ?? ''),
    )!
    const badgeCount = badgeEntryCount(section)
    expect(badgeCount).toBe(88)
    expect(livePages.coot.foods?.length).toBe(88)
    expect(livePages.coot.favorite?.name).toBe('Golden Apple')
  })
})