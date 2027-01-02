import {
  ITEM_NUMBER_TOKEN_RE,
  itemHrefForId,
  itemIdForGameKey,
  itemIdForName,
  loadGameItemKeys,
} from './catalogItemIntegrity.mjs'

export { loadGameItemKeys }

export function gameKeyForDisplayName(name, gameKeys) {
  const lower = String(name ?? '').trim().toLowerCase()
  if (!lower) return null
  for (const [key, entry] of Object.entries(gameKeys)) {
    if (entry?.name?.trim().toLowerCase() === lower) return key
  }
  return null
}

/**
 * @param {string} name
 * @param {Record<string, { name?: string }>} gameKeys
 * @param {Map<string, { id: string, name: string, category: string }>} itemsById
 * @param {Map<string, unknown[]>} byName
 */
export function resolveFoodTrustDisplayName(name, gameKeys, itemsById, byName) {
  const trimmed = String(name ?? '').trim()
  const itemMatch = ITEM_NUMBER_TOKEN_RE.exec(trimmed)
  if (!itemMatch) {
    const itemId = itemIdForName(trimmed, byName)
    return { name: trimmed, gameKey: null, itemId }
  }
  const gameKey = itemMatch[1]
  const gameName = gameKeys[gameKey]?.name
  if (!gameName) {
    return { name: trimmed, gameKey, itemId: null }
  }
  const itemId = itemIdForGameKey(gameKey, gameKeys, byName)
  const catalogName = itemId ? (itemsById.get(itemId)?.name ?? gameName) : gameName
  return { name: catalogName, gameKey, itemId }
}

/**
 * @param {{ name: string, points: number }} row
 */
export function normalizeFoodTrustRow(row, gameKeys, itemsById, byName) {
  const { name, gameKey: fromToken } = resolveFoodTrustDisplayName(row.name, gameKeys, itemsById, byName)
  const gameKey = fromToken ?? gameKeyForDisplayName(name, gameKeys)
  return { name, points: row.points, gameKey }
}

export function foodTrustRowIdentity(row) {
  if (row.gameKey) return `key:${row.gameKey}\0${row.points}`
  return `name:${row.name}\0${row.points}`
}

/** Stable per-item identity within one pet (ignores trust points). */
export function foodTrustItemIdentity(row) {
  if (row.gameKey) return `key:${row.gameKey}`
  return `name:${String(row.name ?? '').trim().toLowerCase()}`
}

/**
 * Collapse repeat live-page food rows per pet: same resolved item + same points → one row;
 * same item + different points → keep higher points and record the merge.
 *
 * @param {Array<{ name: string, points: number, gameKey?: string | null }>} rows
 */
export function dedupeFoodTrustRows(rows) {
  const order = []
  const byId = new Map()
  let collapsedRepeatRows = 0
  /** @type {Array<{ name: string, keptPoints: number, droppedPoints: number }>} */
  const pointMerges = []

  for (const row of rows) {
    const id = foodTrustItemIdentity(row)
    const existing = byId.get(id)
    if (!existing) {
      const copy = { ...row }
      byId.set(id, copy)
      order.push(id)
      continue
    }
    collapsedRepeatRows += 1
    if (row.points === existing.points) continue
    const kept = Math.max(existing.points, row.points)
    const dropped = Math.min(existing.points, row.points)
    pointMerges.push({ name: existing.name, keptPoints: kept, droppedPoints: dropped })
    existing.points = kept
  }

  const foods = order.map((id) => byId.get(id))
  return { foods, collapsedRepeatRows, pointMerges }
}

/**
 * @param {{ favorite?: { name: string, points: number } | null, foods: Array<{ name: string, points: number }> }} capture
 */
export function resolveLiveCapture(capture, gameKeys, itemsById, byName) {
  const normalized = (capture.foods ?? []).map((row) =>
    normalizeFoodTrustRow(row, gameKeys, itemsById, byName),
  )
  const { foods, collapsedRepeatRows, pointMerges } = dedupeFoodTrustRows(normalized)
  let favorite = capture.favorite ?? null
  if (favorite?.name) {
    const resolved = resolveFoodTrustDisplayName(favorite.name, gameKeys, itemsById, byName)
    favorite = { name: resolved.name, points: favorite.points }
  }
  return { ...capture, foods, favorite, collapsedRepeatRows, pointMerges }
}