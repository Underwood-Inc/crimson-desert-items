/**
 * Fish item names sourced from data/scraped/thgl-item-index.json (materials catches + fish consumables).
 * Used by apply-item-taxonomy.mjs and audit-item-taxonomy.mjs — no invented items.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

const MATERIAL_NAME_BLOCK =
  /recipe|blueprint|sighting|fountain|creaky|kinetic|sculpted|equipment|witch's workshop/i

const MATERIAL_FISH_PATTERN =
  /fish|seabream|bass|carp|shrimp|squid|seahorse|angler|sailfish|blobfish|catfish|parrotfish|clownfish|paddlefish|knifejaw|mackerel|burbot|perch|pike|lenok|spirlin|minnow|gudgeon|rasbora|tench|loach|coelacanth|dolphin|manta|marlin|sunfish|ricefish|crayfish|lionfish|batfish|yellowtail|eel|octopus|crab|lobster|abalone|jellyfish/i

const CONSUMABLE_FISH_PATTERN =
  /fish|seafood|seabream|bass|shrimp|squid|abalone/i

/** Processed fish goods that stay materials but belong in the Fish subcategory. */
export const EXTRA_FISH_MATERIAL_NAMES = [
  'Fish Meat',
  'Packaged Fish Meat',
  'Fish Fillet',
]

export function loadThglIndex() {
  const raw = readFileSync(`${ROOT}/data/scraped/thgl-item-index.json`, 'utf8')
  return JSON.parse(raw)
}

export function fishMaterialNamesFromIndex(index = loadThglIndex()) {
  const names = new Set(EXTRA_FISH_MATERIAL_NAMES)
  for (const entry of index) {
    if (entry.category !== 'materials') continue
    const name = entry.name?.trim()
    if (!name || MATERIAL_NAME_BLOCK.test(name)) continue
    if (!MATERIAL_FISH_PATTERN.test(name)) continue
    names.add(name)
  }
  return [...names].sort((a, b) => a.localeCompare(b))
}

export function fishConsumableNamesFromIndex(index = loadThglIndex()) {
  const names = new Set()
  for (const entry of index) {
    if (entry.category !== 'consumables') continue
    const name = entry.name?.trim()
    if (!name || /^Recipe:/i.test(name)) continue
    if (!CONSUMABLE_FISH_PATTERN.test(name)) continue
    names.add(name)
  }
  return [...names].sort((a, b) => a.localeCompare(b))
}

export function allFishSubcategoryNames(index = loadThglIndex()) {
  return [...new Set([...fishMaterialNamesFromIndex(index), ...fishConsumableNamesFromIndex(index)])]
}