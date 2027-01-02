import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { isFoodTrustSectionTitle } from '../molecules/catalog/compactListPresentation.ts'
import {
  buildTrustFoodFromLiveCapture,
  loadPetFoodTrustLivePages,
} from '../../scripts/lib/petFoodTrustLiveApply.mjs'
import { buildItemLookup, loadGameItemKeys } from '../../scripts/lib/catalogItemIntegrity.mjs'
import { petSlugFromItemId } from '../../scripts/lib/petTrustSections.mjs'
import { resolveLiveCapture } from '../../scripts/lib/petFoodTrustResolve.mjs'

const sqlitePath = fileURLToPath(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url))
const catalog = new SqliteItemCatalog(openNodeSqlite(sqlitePath))

const livePages = loadPetFoodTrustLivePages()
const lookupDb = new DatabaseSync(sqlitePath)
const catalogLookup = {
  gameKeys: loadGameItemKeys(),
  ...buildItemLookup(lookupDb),
}

function parseDbFoods(slug: string) {
  const row = lookupDb
    .prepare(`SELECT lines_json, links_json FROM item_sections WHERE item_id=? AND title='Food''s Trust Points'`)
    .get(`pet-${slug}`)
  const tokens = JSON.parse(row.lines_json ?? '[]') as string[]
  const foods = []
  for (let i = 0; i < tokens.length - 1; i += 2) {
    foods.push({ name: tokens[i], points: Number(String(tokens[i + 1]).replace(/^\+/, '')) })
  }
  return { foods, linksJson: row.links_json as string }
}

const slugs = lookupDb
  .prepare(
    `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
  )
  .all()
  .map((r) => petSlugFromItemId(r.item_id))
  .filter(Boolean) as string[]

describe('pet Food’s Trust Points vs live page capture (121 pets)', () => {
  expect(slugs.length).toBe(121)

  test.each(slugs.map((slug) => [slug] as const))('%s matches resolved live capture', (slug) => {
    const capture = livePages[slug]
    expect(capture?.foods?.length, `${slug} live capture`).toBeGreaterThan(0)

    const resolved = resolveLiveCapture(
      capture,
      catalogLookup.gameKeys,
      catalogLookup.itemsById,
      catalogLookup.byName,
    )
    const expected = buildTrustFoodFromLiveCapture(capture, catalogLookup)
    const db = parseDbFoods(slug)
    expect(db.foods).toEqual(resolved.foods.map(({ name, points }) => ({ name, points })))
    expect(JSON.parse(expected.linksJson)).toEqual(JSON.parse(db.linksJson))

    const section = catalog.getItemDetail(`pet-${slug}`)!.sections.find((s) =>
      isFoodTrustSectionTitle(s.title ?? ''),
    )!
    const presented = presentSection(section)
    const list = presented.entries.find((e) => e.kind === 'foodTrustList')
    expect(list?.kind).toBe('foodTrustList')
    if (list?.kind === 'foodTrustList') {
      expect(list.rows.length).toBe(resolved.foods.length)
    }

    const fav = resolved.favorite
    if (fav) {
      const listEntry = presented.entries.find((e) => e.kind === 'foodTrustList')
      expect(listEntry?.kind).toBe('foodTrustList')
      if (listEntry?.kind === 'foodTrustList') {
        expect(listEntry.headerFavorite).toEqual(fav)
      }
      if (resolved.foods.some((f) => f.name === fav.name)) {
        const row = list?.kind === 'foodTrustList' ? list.rows.find((r) => r.name === fav.name) : undefined
        expect(row?.favoriteTrustPoints).toBe(fav.points)
      }
    }
  })

  test('no stored or rendered food name uses Item # placeholders', () => {
    const itemNumber = /^Item #\d+$/
    for (const slug of slugs) {
      const db = parseDbFoods(slug)
      for (const row of db.foods) {
        expect(row.name, slug).not.toMatch(itemNumber)
      }
      const section = catalog.getItemDetail(`pet-${slug}`)!.sections.find((s) =>
        isFoodTrustSectionTitle(s.title ?? ''),
      )!
      const presented = presentSection(section)
      for (const entry of presented.entries) {
        if (entry.kind !== 'foodTrustList') continue
        for (const row of entry.rows) {
          expect(row.name, slug).not.toMatch(itemNumber)
        }
      }
    }
  })

  test('boarhound and guard-dog-boarhound share foods but not favorites', () => {
    const a = resolveLiveCapture(
      livePages.boarhound,
      catalogLookup.gameKeys,
      catalogLookup.itemsById,
      catalogLookup.byName,
    )
    const b = resolveLiveCapture(
      livePages['guard-dog-boarhound'],
      catalogLookup.gameKeys,
      catalogLookup.itemsById,
      catalogLookup.byName,
    )
    expect(a.foods).toEqual(b.foods)
    expect(a.favorite?.name).toBe('Lean Bird Meat')
    expect(b.favorite?.name).toBe('Fine Meat')
  })
})