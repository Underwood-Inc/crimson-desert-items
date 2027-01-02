/**
 * Rebuild catalog "Food's Trust Points" section lines from sourced CrimsonDB pet trust data
 * (`data/scraped/crimsondb-pet-trust.json`). Does not expand food groups from catalog baseline.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PET_TRUST_PATH = fileURLToPath(
  new URL('../../data/scraped/crimsondb-pet-trust.json', import.meta.url),
)

export function loadPetTrustDataset(path = PET_TRUST_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  return raw.pets ?? raw
}

/** @param {{ itemKey?: number, itemName?: string, groupKey?: number, groupName?: string, points: number }} entry */
export function trustEntryLabel(entry) {
  if (entry.itemName) return entry.itemName.trim()
  if (entry.groupName) return entry.groupName.trim()
  return null
}

/**
 * Lowest trust-point tier in the sourced food list. CrimsonDB marks these rows as the pet’s
 * favorite foods in the Food’s Trust Points list (e.g. Boarhound +10 meat/fruit groups).
 * The separate `trust.favorite` metadata field often disagrees (e.g. Lean Bird Meat +35).
 */
export function trustFoodFavoritePointsTier(trust) {
  const items = trust?.items ?? []
  if (!items.length) return null
  let min = Infinity
  for (const entry of items) {
    const points = entry.points
    if (typeof points === 'number' && Number.isFinite(points)) min = Math.min(min, points)
  }
  return Number.isFinite(min) ? min : null
}

/** @returns {{ name: string, points: number } | null} scraped metadata (not used for favorite flags) */
export function metadataFavoriteEntry(trust) {
  if (!trust?.favorite) return null
  const name = trustEntryLabel(trust.favorite)
  const points = trust.favorite.points
  if (!name || typeof points !== 'number' || !Number.isFinite(points)) return null
  return { name, points }
}

/**
 * Canonical food rows from CrimsonDB trust.items in source order.
 * Favorite flags: every row at {@link trustFoodFavoritePointsTier}, not trust.favorite metadata.
 * @returns {Array<{ name: string, points: number, favorite: boolean }>}
 */
export function expectedTrustFoodEntries(trust) {
  const favoriteTier = trustFoodFavoritePointsTier(trust)
  const entries = []
  for (const entry of trust?.items ?? []) {
    const name = trustEntryLabel(entry)
    const points = entry.points
    if (!name || typeof points !== 'number' || !Number.isFinite(points)) continue
    entries.push({
      name,
      points,
      favorite: favoriteTier != null && points === favoriteTier,
    })
  }
  return entries
}

/** Foods marked favorite by the list-tier rule. */
export function derivedFavoriteFoodEntries(trust) {
  return expectedTrustFoodEntries(trust).filter((row) => row.favorite)
}

/** @returns {{ lines: string[], links: string[] }} */
export function buildTrustFoodLinesFromTrust(trust) {
  const entries = expectedTrustFoodEntries(trust)
  const lines = []
  const links = []
  for (const row of entries) {
    lines.push(row.name, `+${row.points}`)
    links.push(row.favorite ? 'favorite' : '')
  }
  return { lines, links }
}

/**
 * @param {string[]} _existingLines ignored (legacy); kept for callers that passed baseline
 * @param {import('./petTrustSections.mjs').TrustShape} trust
 */
export function buildTrustFoodLines(_existingLines, trust) {
  return buildTrustFoodLinesFromTrust(trust).lines
}

/** Flatten trust to alternating tokens (includes favorite when present). */
export function trustItemsToLineTokens(trust) {
  return buildTrustFoodLinesFromTrust(trust).lines
}

/** @param {string[]} tokens */
export function parseTrustFoodLineTokens(tokens) {
  const arr = tokens.map((line) => String(line))
  const rows = []
  for (let i = 0; i < arr.length - 1; i += 2) {
    const pointsToken = arr[i + 1] ?? ''
    const match = /^\+\s*(\d+)$/.exec(pointsToken.replace(/\s/g, ''))
    if (!match) continue
    rows.push({ name: arr[i], points: Number(match[1]) })
  }
  return rows
}

/** Number of food rows (name + points pairs). */
export function countTrustFoodEntries(tokens) {
  return parseTrustFoodLineTokens(tokens).length
}

export function petSlugFromItemId(itemId) {
  if (!itemId?.startsWith('pet-')) return null
  return itemId.slice('pet-'.length)
}

export function sourcedTrustFoodEntryCount(_baselineLines, trust) {
  return expectedTrustFoodEntries(trust).length
}

/**
 * Multiset key for duplicate detection.
 * @param {{ name: string, points: number }} row
 */
export function trustFoodRowKey(row) {
  return `${row.name}\0${row.points}`
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function applyPetTrustFoodSections(db, options = {}) {
  const pets = loadPetTrustDataset(options.petTrustPath)
  const rows = db
    .prepare(
      `SELECT record_id, position, item_id, title, lines_json, links_json
       FROM item_sections
       WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%'`,
    )
    .all()

  const update = db.prepare(
    `UPDATE item_sections SET lines_json = ?, links_json = ?, line_count = ? WHERE record_id = ? AND position = ?`,
  )

  let updated = 0
  for (const row of rows) {
    const slug = petSlugFromItemId(row.item_id)
    const pet = slug ? pets[slug] : null
    if (!pet?.trust) continue
    const hasContent = expectedTrustFoodEntries(pet.trust).length > 0
    if (!hasContent) continue

    const { lines, links } = buildTrustFoodLinesFromTrust(pet.trust)
    const json = JSON.stringify(lines)
    const linksJson = JSON.stringify(links)
    const lineCount = lines.length
    if (json === row.lines_json && (row.links_json ?? '[]') === linksJson && row.line_count === lineCount) {
      continue
    }
    if (!options.dryRun) {
      update.run(json, linksJson, lineCount, row.record_id, row.position)
    }
    updated += 1
  }

  return { petTrustSectionUpdates: updated }
}

// --- Legacy baseline helpers (tests / tooling only; no longer used in merge) ---

const BASELINE_PATH = fileURLToPath(
  new URL('../../data/scraped/pet-food-trust-section-baseline.json', import.meta.url),
)

let baselineCache = null

/** @returns {Map<string, { lines: string[], links?: unknown[], line_count?: number }>} */
export function loadPetFoodTrustSectionBaseline(path = BASELINE_PATH) {
  if (baselineCache && path === BASELINE_PATH) {
    return baselineCache
  }
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  const map = new Map()
  for (const [itemId, section] of Object.entries(raw.sections ?? {})) {
    map.set(itemId, section)
  }
  if (path === BASELINE_PATH) baselineCache = map
  return map
}

export function collectTrustGroupLabels(pets = loadPetTrustDataset()) {
  const labels = new Set()
  for (const pet of Object.values(pets)) {
    for (const entry of pet.trust?.items ?? []) {
      if (entry.groupName) labels.add(entry.groupName.trim())
    }
  }
  return labels
}

export function collectGroupExpansionPairs(existing, pointsSuffix, excludeNames, groupLabels) {
  const exclude = new Set(excludeNames)
  const seen = new Set()
  const out = []
  for (let i = 0; i < existing.length - 1; i += 2) {
    const name = String(existing[i])
    const pts = String(existing[i + 1] ?? '')
    if (pts !== pointsSuffix) continue
    if (exclude.has(name) || groupLabels.has(name)) continue
    const key = `${name}\0${pts}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name, pts)
  }
  return out
}

/** @deprecated use buildTrustFoodLinesFromTrust */
export function mergeTrustFoodLines(existingLines, trust) {
  return buildTrustFoodLines(existingLines, trust)
}