/**
 * Parse CrimsonDB pet detail HTML (SSR) for Favorite Food + Food's Trust Points cards.
 */
import { buildItemLookup, loadGameItemKeys } from './catalogItemIntegrity.mjs'
import {
  foodTrustRowIdentity,
  normalizeFoodTrustRow,
  resolveFoodTrustDisplayName,
} from './petFoodTrustResolve.mjs'

const FOOD_CARD_RE =
  /class="food-card-name"[^>]*>([^<]+)<\/span><span class="food-card-pts"[^>]*>(\+?\d+)/g

/**
 * @param {string} html
 * @returns {{
 *   favorite: { name: string, points: number } | null,
 *   foods: Array<{ name: string, points: number }>,
 *   tabGroupHeadings: string[],
 * }}
 */
export function parsePetFoodTrustPageHtml(html) {
  const favNames = [...html.matchAll(/class="fav-chip-name"[^>]*>([^<]+)</g)].map((m) =>
    m[1].trim(),
  )
  const favPtTokens = [...html.matchAll(/class="fav-chip-pts"[^>]*>(\+?\d+)/g)].map((m) =>
    parsePointsToken(m[1]),
  )

  let favorite = null
  if (favNames.length > 0 && favPtTokens.length > 0) {
    favorite = { name: favNames[0], points: favPtTokens[0] }
  }

  const foods = []
  let match
  while ((match = FOOD_CARD_RE.exec(html)) !== null) {
    foods.push({ name: match[1].trim(), points: parsePointsToken(match[2]) })
  }

  const tabGroupHeadings = []
  const tabRe = /class="tab"[^>]*>([^<]+?)<\/span><span class="tab-pts"[^>]*>(\+?\d+)/g
  while ((match = tabRe.exec(html)) !== null) {
    const name = match[1].trim()
    if (name && !/^Small Bone$/i.test(name)) {
      tabGroupHeadings.push({ name, points: parsePointsToken(match[2]) })
    }
  }

  return { favorite, foods, tabGroupHeadings }
}

function parsePointsToken(token) {
  const n = Number(String(token).replace(/^\+/, '').trim())
  return Number.isFinite(n) ? n : NaN
}

export function rowKey(row) {
  return foodTrustRowIdentity(row)
}

/**
 * @param {import('node:sqlite').DatabaseSync | null} db
 */
export function normalizeFoodTrustRows(rows, db) {
  const gameKeys = loadGameItemKeys()
  const lookup = db ? buildItemLookup(db) : { itemsById: new Map(), byName: new Map() }
  return rows.map((row) => normalizeFoodTrustRow(row, gameKeys, lookup.itemsById, lookup.byName))
}

export function normalizeFavorite(favorite, db) {
  if (!favorite?.name) return favorite
  const gameKeys = loadGameItemKeys()
  const lookup = db ? buildItemLookup(db) : { itemsById: new Map(), byName: new Map() }
  const { name } = resolveFoodTrustDisplayName(
    favorite.name,
    gameKeys,
    lookup.itemsById,
    lookup.byName,
  )
  return { name, points: favorite.points }
}

export function multisetFromRows(rows) {
  const map = new Map()
  for (const row of rows) {
    const k = rowKey(row)
    map.set(k, (map.get(k) ?? 0) + 1)
  }
  return map
}

/**
 * @param {Array<{ name: string, points: number }>} live
 * @param {Array<{ name: string, points: number }>} stored
 */
export function diffLiveVsStoredFoods(live, stored) {
  const liveMs = multisetFromRows(live)
  const storedMs = multisetFromRows(stored)
  const missingOnStored = []
  const extraOnStored = []
  const countMismatches = []

  for (const [key, liveCount] of liveMs) {
    const storedCount = storedMs.get(key) ?? 0
    if (storedCount === 0) {
      const [name, points] = key.split('\0')
      missingOnStored.push({ name, points: Number(points), liveCount })
    } else if (storedCount !== liveCount) {
      const [name, points] = key.split('\0')
      countMismatches.push({
        name,
        points: Number(points),
        liveCount,
        storedCount,
        kind: liveCount > storedCount ? 'missing_duplicate_on_stored' : 'extra_duplicate_on_stored',
      })
    }
  }

  for (const [key, storedCount] of storedMs) {
    if (!liveMs.has(key)) {
      const [name, points] = key.split('\0')
      extraOnStored.push({ name, points: Number(points), storedCount })
    }
  }

  const orderMatches =
    live.length === stored.length &&
    live.every((row, i) => row.name === stored[i]?.name && row.points === stored[i]?.points)

  const wrongPoints = []
  const liveByName = new Map()
  for (const row of live) {
    if (!liveByName.has(row.name)) liveByName.set(row.name, row.points)
    else if (liveByName.get(row.name) !== row.points) {
      /* name appears at multiple point tiers on page — skip wrongPoints heuristic */
    }
  }
  for (const row of stored) {
    if (extraOnStored.some((e) => e.name === row.name && e.points === row.points)) continue
    if (missingOnStored.some((e) => e.name === row.name && e.points === row.points)) continue
    const livePts = liveByName.get(row.name)
    if (livePts != null && livePts !== row.points && !live.some((r) => r.name === row.name && r.points === row.points)) {
      wrongPoints.push({ name: row.name, storedPoints: row.points, livePoints: livePts })
    }
  }

  return {
    orderMatches,
    missingOnStored,
    extraOnStored,
    countMismatches,
    wrongPoints,
  }
}

export function parseStoredFavoriteFromLinks(linksJson, foods) {
  if (linksJson && typeof linksJson === 'object' && !Array.isArray(linksJson)) {
    const fav = linksJson.favorite
    if (fav?.name && typeof fav.points === 'number') {
      return { name: fav.name, points: fav.points }
    }
    linksJson = linksJson.rows ?? []
  }
  const links = Array.isArray(linksJson) ? linksJson : []
  for (let i = 0; i < links.length; i += 1) {
    const raw = links[i]
    const link =
      typeof raw === 'string'
        ? raw.trim()
        : raw && typeof raw === 'object'
          ? ''
          : String(raw ?? '').trim()
    const m = /^favorite:(\d+)$/.exec(link)
    if (m && foods[i]) {
      return { name: foods[i].name, points: Number(m[1]) }
    }
  }
  return null
}