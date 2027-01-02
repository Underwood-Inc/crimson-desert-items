import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import {
  dedupeFoodTrustRows,
  foodTrustItemIdentity,
  normalizeFoodTrustRow,
  resolveLiveCapture,
} from '../../scripts/lib/petFoodTrustResolve.mjs'
import {
  loadPetFoodTrustLivePages,
  summarizePetFoodTrustDedupe,
} from '../../scripts/lib/petFoodTrustLiveApply.mjs'
import { buildItemLookup, loadGameItemKeys } from '../../scripts/lib/catalogItemIntegrity.mjs'
import { petSlugFromItemId } from '../../scripts/lib/petTrustSections.mjs'
const sqlitePath = fileURLToPath(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url))
const lookupDb = new DatabaseSync(sqlitePath)
const catalogLookup = {
  gameKeys: loadGameItemKeys(),
  ...buildItemLookup(lookupDb),
}

const slugs = lookupDb
  .prepare(
    `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
  )
  .all()
  .map((r) => petSlugFromItemId(r.item_id))
  .filter(Boolean) as string[]

describe('pet food trust dedupe', () => {
  test('merges same item + same points and keeps higher when points differ', () => {
    const { foods, collapsedRepeatRows, pointMerges } = dedupeFoodTrustRows([
      { name: 'Lean Bird Meat', points: 10, gameKey: '123' },
      { name: 'Lean Bird Meat', points: 10, gameKey: '123' },
      { name: 'Lean Bird Meat', points: 20, gameKey: '123' },
    ])
    expect(foods).toEqual([{ name: 'Lean Bird Meat', points: 20, gameKey: '123' }])
    expect(collapsedRepeatRows).toBe(2)
    expect(pointMerges).toEqual([{ name: 'Lean Bird Meat', keptPoints: 20, droppedPoints: 10 }])
  })

  test('boarhound live capture collapses duplicate Lean Bird Meat +10 rows', () => {
    const livePages = loadPetFoodTrustLivePages()
    const resolved = resolveLiveCapture(
      livePages.boarhound,
      catalogLookup.gameKeys,
      catalogLookup.itemsById,
      catalogLookup.byName,
    )
    const rawLean = livePages.boarhound.foods!.filter((r) => r.name === 'Lean Bird Meat' && r.points === 10)
    expect(rawLean.length).toBeGreaterThan(1)
    const leanRows = resolved.foods.filter((r) => r.name === 'Lean Bird Meat')
    expect(leanRows).toHaveLength(1)
    expect(leanRows[0]?.points).toBe(10)
    expect(resolved.collapsedRepeatRows).toBeGreaterThan(0)
  })

  test.each(slugs.map((slug) => [slug] as const))('%s stored foods have unique item identity', (slug) => {
    const row = lookupDb
      .prepare(
        `SELECT lines_json FROM item_sections WHERE item_id = ? AND title = 'Food''s Trust Points'`,
      )
      .get(`pet-${slug}`)
    const tokens = JSON.parse(row.lines_json ?? '[]') as string[]
    const seen = new Set<string>()
    for (let i = 0; i < tokens.length - 1; i += 2) {
      const normalized = normalizeFoodTrustRow(
        { name: String(tokens[i]), points: Number(String(tokens[i + 1]).replace(/^\+/, '')) },
        catalogLookup.gameKeys,
        catalogLookup.itemsById,
        catalogLookup.byName,
      )
      const id = foodTrustItemIdentity(normalized)
      expect(seen.has(id), `${slug} duplicate ${tokens[i]}`).toBe(false)
      seen.add(id)
    }
  })

  test('dedupe summary covers 121 pets', () => {
    const summary = summarizePetFoodTrustDedupe(loadPetFoodTrustLivePages(), catalogLookup)
    expect(summary.totalPets).toBe(121)
    const boarhound = summary.pets.find((p) => p.slug === 'boarhound')
    const guard = summary.pets.find((p) => p.slug === 'guard-dog-boarhound')
    expect(boarhound?.dedupedFoodCount).toBeLessThan(boarhound!.rawFoodCount)
    expect(guard?.dedupedFoodCount).toBeLessThan(guard!.rawFoodCount)
  })
})