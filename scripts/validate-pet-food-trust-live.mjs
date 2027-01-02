/**
 * Fetch live crimsondb.gg/pets/<slug> for all catalog pets and compare to SQLite food sections.
 * Output: data/scraped/pet-food-trust-validation.json
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { petSlugFromItemId } from './lib/petTrustSections.mjs'
import {
  diffLiveVsStoredFoods,
  normalizeFavorite,
  normalizeFoodTrustRows,
  parsePetFoodTrustPageHtml,
  parseStoredFavoriteFromLinks,
} from './lib/petFoodTrustPageParse.mjs'
import { loadPetFoodTrustLivePages } from './lib/petFoodTrustLiveApply.mjs'
import { buildItemLookup, loadGameItemKeys } from './lib/catalogItemIntegrity.mjs'
import { resolveLiveCapture } from './lib/petFoodTrustResolve.mjs'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const outPath = fileURLToPath(new URL('../data/scraped/pet-food-trust-validation.json', import.meta.url))

const db = new DatabaseSync(dbPath)
const gameKeys = loadGameItemKeys()
const { itemsById, byName } = buildItemLookup(db)
const lookup = { gameKeys, itemsById, byName }
const slugs = db
  .prepare(
    `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
  )
  .all()
  .map((row) => petSlugFromItemId(row.item_id))
  .filter(Boolean)

const CONCURRENCY = 6

async function fetchPage(slug) {
  const url = `https://crimsondb.gg/pets/${encodeURIComponent(slug)}`
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'crimson-desert-items/validate' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const html = await res.text()
      if (!html.includes('food-card-name') && !html.includes("Food's Trust Points")) {
        throw new Error('missing food trust markup')
      }
      return { url, html, ok: true }
    } catch (error) {
      if (attempt === 1) {
        return { url, ok: false, error: error instanceof Error ? error.message : String(error) }
      }
      await new Promise((r) => setTimeout(r, 800))
    }
  }
  return { url, ok: false, error: 'unreachable' }
}

function storedSection(slug) {
  const row = db
    .prepare(`SELECT lines_json, links_json FROM item_sections WHERE item_id = ? AND title = 'Food''s Trust Points'`)
    .get(`pet-${slug}`)
  const tokens = JSON.parse(row.lines_json ?? '[]')
  const linksRaw = JSON.parse(row.links_json ?? '[]')
  const rawFoods = []
  for (let i = 0; i < tokens.length - 1; i += 2) {
    const points = Number(String(tokens[i + 1]).replace(/^\+/, ''))
    rawFoods.push({ name: String(tokens[i]), points })
  }
  const foods = normalizeFoodTrustRows(rawFoods, db)
  const favorite = normalizeFavorite(parseStoredFavoriteFromLinks(linksRaw, rawFoods), db)
  const links = Array.isArray(linksRaw) ? linksRaw : (linksRaw.rows ?? [])
  return { foods, links, favorite }
}

function expectedFromLivePages(slug) {
  const capture = loadPetFoodTrustLivePages()[slug]
  if (!capture?.foods?.length) return null
  return resolveLiveCapture(capture, gameKeys, itemsById, byName)
}

async function mapPool(items, limit, fn) {
  const results = new Array(items.length)
  let cursor = 0
  async function worker() {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await fn(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return results
}

const generatedAt = new Date().toISOString()
console.log(`Validating ${slugs.length} pets against live CrimsonDB pages…`)

const results = await mapPool(slugs, CONCURRENCY, async (slug) => {
  const fetchResult = await fetchPage(slug)
  const stored = storedSection(slug)

  if (!fetchResult.ok) {
    return {
      slug,
      sourceUrl: fetchResult.url,
      fetchOk: false,
      fetchError: fetchResult.error,
      match: false,
      stored,
    }
  }

  const parsed = parsePetFoodTrustPageHtml(fetchResult.html)
  const liveFoods = normalizeFoodTrustRows(parsed.foods, db)
  const liveFav = normalizeFavorite(parsed.favorite, db)
  const expected = expectedFromLivePages(slug)
  const compareLive = expected?.foods ?? liveFoods
  const compareFav = expected?.favorite ?? liveFav
  const foodDiff = diffLiveVsStoredFoods(compareLive, stored.foods)

  const favoriteDiff = []
  const storedFav = stored.favorite

  if (compareFav && !storedFav) {
    favoriteDiff.push({ kind: 'missing_stored_favorite', live: compareFav })
  } else if (!compareFav && storedFav) {
    favoriteDiff.push({ kind: 'extra_stored_favorite', stored: storedFav })
  } else if (compareFav && storedFav) {
    if (compareFav.name !== storedFav.name || compareFav.points !== storedFav.points) {
      favoriteDiff.push({ kind: 'favorite_mismatch', live: compareFav, stored: storedFav })
    }
  }

  const headingLeaks = foodDiff.extraOnStored.filter((row) =>
    parsed.tabGroupHeadings.some((h) => h.name === row.name && h.points === row.points),
  )

  const match =
    fetchResult.ok &&
    foodDiff.missingOnStored.length === 0 &&
    foodDiff.extraOnStored.length === 0 &&
    foodDiff.countMismatches.length === 0 &&
    foodDiff.wrongPoints.length === 0 &&
    favoriteDiff.length === 0 &&
    foodDiff.orderMatches

  return {
    slug,
    sourceUrl: fetchResult.url,
    fetchOk: true,
    match,
    live: {
      favorite: compareFav,
      foodCount: compareLive.length,
      foods: compareLive,
    },
    stored: {
      favorite: storedFav,
      foodCount: stored.foods.length,
      foods: stored.foods,
    },
    discrepancies: {
      food: foodDiff,
      favorite: favoriteDiff,
      headingLeaksOnStored: headingLeaks,
    },
  }
})

const fetchFailed = results.filter((r) => !r.fetchOk)
const matched = results.filter((r) => r.fetchOk && r.match)
const mismatched = results.filter((r) => r.fetchOk && !r.match)

const summary = {
  generatedAt,
  totalPets: slugs.length,
  fetchOk: results.filter((r) => r.fetchOk).length,
  fetchFailed: fetchFailed.length,
  exactMatch: matched.length,
  mismatch: mismatched.length,
  mismatchSlugs: mismatched.map((r) => r.slug),
  fetchFailedSlugs: fetchFailed.map((r) => r.slug),
}

const report = { summary, pets: results }
writeFileSync(outPath, JSON.stringify(report, null, 2))

console.log(JSON.stringify(summary, null, 2))
console.log(`Wrote ${outPath}`)