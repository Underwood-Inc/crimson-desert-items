/**
 * Pet Food's Trust Points: applied from per-pet live CrimsonDB page captures
 * (`data/scraped/pet-food-trust-live-pages.json`). Legacy bundle/baseline helpers remain for tooling.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildItemLookup } from './catalogItemIntegrity.mjs'
import {
  buildTrustFoodFromLiveCapture,
  loadPetFoodTrustLivePages,
} from './petFoodTrustLiveApply.mjs'
import { loadGameItemKeys } from './petFoodTrustResolve.mjs'

const PET_TRUST_PATH = fileURLToPath(
  new URL('../../data/scraped/crimsondb-pet-trust.json', import.meta.url),
)
const BASELINE_PATH = fileURLToPath(
  new URL('../../data/scraped/pet-food-trust-section-baseline.json', import.meta.url),
)

export function loadPetTrustDataset(path = PET_TRUST_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  return raw.pets ?? raw
}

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

/** @param {{ itemKey?: number, itemName?: string, groupKey?: number, groupName?: string, points: number }} entry */
export function trustEntryLabel(entry) {
  if (entry.itemName) return entry.itemName.trim()
  if (entry.groupName) return entry.groupName.trim()
  return null
}

/** Flatten trust.items to alternating name / +points tokens (no favorite — not stored in this section). */
export function trustItemsToLineTokens(trust) {
  const tokens = []
  for (const entry of trust.items ?? []) {
    const label = trustEntryLabel(entry)
    if (!label) continue
    tokens.push(label, `+${entry.points}`)
  }
  return tokens
}

/** Number of food rows (name + points pairs). */
export function countTrustFoodEntries(tokens) {
  const arr = tokens.map((line) => String(line))
  let count = 0
  for (let i = 0; i < arr.length - 1; i += 2) {
    if (/^\+\d+$/.test(arr[i + 1] ?? '')) count += 1
  }
  return count
}

/** Food-group labels used in CrimsonDB pet trust (not expandable item rows). */
export function collectTrustGroupLabels(pets = loadPetTrustDataset()) {
  const labels = new Set()
  for (const pet of Object.values(pets)) {
    for (const entry of pet.trust?.items ?? []) {
      if (entry.groupName) labels.add(entry.groupName.trim())
    }
  }
  return labels
}

/**
 * Catalog expansion rows for a food group: matching point suffix from baseline lines,
 * excluding post-group explicit trust item names and group labels.
 */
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

/**
 * Build full lines_json: CrimsonDB trust order + catalog group expansions + post-group trust items.
 * @param {string[]} existingLines catalog section baseline (catalog_1 restore)
 * @param {{ items: Array<{ itemKey?: number, itemName?: string, groupName?: string, points: number }> }} trust
 * @param {Set<string>} groupLabels
 */
export function buildTrustFoodLines(existingLines, trust, groupLabels = collectTrustGroupLabels()) {
  const existing = existingLines.map((line) => String(line))
  const items = trust.items ?? []
  const out = []

  for (let idx = 0; idx < items.length; idx += 1) {
    const entry = items[idx]
    if (entry.itemKey && entry.itemName) {
      out.push(entry.itemName, `+${entry.points}`)
      continue
    }
    if (entry.groupName) {
      const pointsSuffix = `+${entry.points}`
      out.push(entry.groupName, pointsSuffix)
      const tailNames = items
        .slice(idx + 1)
        .filter((row) => row.itemName && row.itemKey)
        .map((row) => row.itemName)
      const expansions = collectGroupExpansionPairs(existing, pointsSuffix, tailNames, groupLabels)
      out.push(...expansions)
    }
  }

  return out
}

/** @deprecated use buildTrustFoodLines */
export function mergeTrustFoodLines(existingLines, trust) {
  return buildTrustFoodLines(existingLines, trust)
}

export function petSlugFromItemId(itemId) {
  if (!itemId?.startsWith('pet-')) return null
  return itemId.slice('pet-'.length)
}

/**
 * Sourced row count after merge (CrimsonDB trust order + catalog expansions from baseline).
 */
export function sourcedTrustFoodEntryCount(baselineLines, trust, groupLabels) {
  return countTrustFoodEntries(buildTrustFoodLines(baselineLines, trust, groupLabels))
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function applyPetTrustFoodSections(db, options = {}) {
  const livePages = loadPetFoodTrustLivePages(options.livePagesPath)
  const gameKeys = loadGameItemKeys(options.gameKeysPath)
  const { itemsById, byName } = buildItemLookup(db)
  const lookup = { gameKeys, itemsById, byName }
  const rows = db
    .prepare(
      `SELECT record_id, position, item_id, title, lines_json, links_json, line_count
       FROM item_sections
       WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%'`,
    )
    .all()

  const update = db.prepare(
    `UPDATE item_sections SET lines_json = ?, links_json = ?, line_count = ? WHERE record_id = ? AND position = ?`,
  )

  let updated = 0
  let skipped = 0
  for (const row of rows) {
    const slug = petSlugFromItemId(row.item_id)
    const capture = slug ? livePages[slug] : null
    if (!capture?.foods?.length) {
      skipped += 1
      continue
    }

    const { lines, linksJson, lineCount } = buildTrustFoodFromLiveCapture(capture, lookup)
    const json = JSON.stringify(lines)
    if (json === row.lines_json && (row.links_json ?? '[]') === linksJson && row.line_count === lineCount) {
      continue
    }
    if (!options.dryRun) {
      update.run(json, linksJson, lineCount, row.record_id, row.position)
    }
    updated += 1
  }

  return { petTrustSectionUpdates: updated, petTrustSectionSkipped: skipped }
}

export { buildTrustFoodFromLiveCapture, loadPetFoodTrustLivePages } from './petFoodTrustLiveApply.mjs'