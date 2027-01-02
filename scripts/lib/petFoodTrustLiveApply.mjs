/**
 * Apply per-pet live CrimsonDB page captures to Food's Trust Points sections.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  itemHrefForId,
  itemIdForGameKey,
  itemIdForName,
  loadGameItemKeys,
} from './catalogItemIntegrity.mjs'
import { resolveLiveCapture } from './petFoodTrustResolve.mjs'

const LIVE_PAGES_PATH = fileURLToPath(
  new URL('../../data/scraped/pet-food-trust-live-pages.json', import.meta.url),
)

/** @returns {Record<string, { sourceUrl?: string, favorite?: { name: string, points: number } | null, foods?: Array<{ name: string, points: number }>, fetchOk?: boolean }>} */
export function loadPetFoodTrustLivePages(path = LIVE_PAGES_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  return raw.pets ?? raw
}

export function favoriteLinkValue(points) {
  return `favorite:${points}`
}

/**
 * @param {{ favorite?: { name: string, points: number } | null, foods: Array<{ name: string, points: number }> }} capture
 * @param {{ gameKeys?: Record<string, { name?: string }>, itemsById?: Map<string, { id: string, name: string, category: string }>, byName?: Map<string, unknown[]> }} [lookup]
 */
export function buildTrustFoodFromLiveCapture(capture, lookup = {}) {
  const gameKeys = lookup.gameKeys ?? loadGameItemKeys()
  const itemsById = lookup.itemsById ?? new Map()
  const byName = lookup.byName ?? new Map()
  const { foods, favorite } = resolveLiveCapture(capture, gameKeys, itemsById, byName)
  const lines = []
  const rowLinks = []

  for (const row of foods) {
    const name = row.name
    lines.push(name, `+${row.points}`)

    const itemId =
      row.gameKey && byName.size
        ? itemIdForGameKey(row.gameKey, gameKeys, byName)
        : byName.size
          ? itemIdForName(row.name, byName)
          : null
    const href = itemId && itemsById ? itemHrefForId(itemId, itemsById) : null
    const isFavoriteRow = favorite && name === favorite.name

    if (isFavoriteRow) {
      rowLinks.push(favoriteLinkValue(favorite.points))
    } else if (href) {
      rowLinks.push({ text: `${name}+${row.points}`, href })
    } else {
      rowLinks.push('')
    }
  }

  const favoriteOnRow = favorite && foods.some((row) => row.name === favorite.name)
  let linksJson
  if (favorite && !favoriteOnRow) {
    linksJson = JSON.stringify({ favorite, rows: rowLinks })
  } else {
    linksJson = JSON.stringify(rowLinks)
  }

  return { lines, linksJson, lineCount: lines.length, favorite, foods }
}