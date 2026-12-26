/**
 * Apply verified Abyss Gear equipment compatibility from data/taxonomy/abyss-gear-usable-on.json
 * into public/data/crimson-desert-items.sqlite (item_usable_on join table).
 * Rebuilds FTS when rows change. Idempotent.
 */
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const dataPath = fileURLToPath(
  new URL('../data/taxonomy/abyss-gear-usable-on.json', import.meta.url),
)

const CANONICAL_TYPES = [
  'Armor',
  'Footwear',
  'Gloves',
  'One-Handed Weapons',
  'Ranged Weapons',
  'Shields',
  'Two-Handed Weapons',
  'Weapons',
]

const dataset = JSON.parse(readFileSync(dataPath, 'utf8'))
const db = new DatabaseSync(dbPath)

const beforeMetrics = db.prepare('SELECT COUNT(*) AS n FROM item_metrics').get().n
const itemTotal = db.prepare('SELECT COUNT(*) AS n FROM items').get().n
const abyssCount = db
  .prepare(`SELECT COUNT(*) AS n FROM items WHERE category = 'abyss_gear'`)
  .get().n

if (itemTotal !== 7882) {
  throw new Error(`Expected 7882 items, found ${itemTotal}`)
}
if (abyssCount !== 209) {
  throw new Error(`Expected 209 abyss_gear items, found ${abyssCount}`)
}
if (dataset.totalItems !== 209 || dataset.items.length !== 209) {
  throw new Error(`Dataset must contain exactly 209 items (got ${dataset.items?.length})`)
}

db.exec(`
  CREATE TABLE IF NOT EXISTS item_usable_on (
    item_id TEXT NOT NULL REFERENCES items(id),
    equipment_type TEXT NOT NULL,
    PRIMARY KEY (item_id, equipment_type)
  )
`)
db.exec(`CREATE INDEX IF NOT EXISTS idx_item_usable_on_type ON item_usable_on(equipment_type)`)

const itemIds = new Set(
  db.prepare(`SELECT id FROM items WHERE category = 'abyss_gear'`).all().map((row) => row.id),
)
const insert = db.prepare(
  `INSERT INTO item_usable_on (item_id, equipment_type) VALUES (?, ?)`,
)

let withRows = 0
let unknown = 0
const rowsToInsert = []

for (const entry of dataset.items) {
  if (!itemIds.has(entry.id)) {
    throw new Error(`Dataset item ${entry.id} is not abyss_gear in SQLite`)
  }
  if (entry.usableOn == null) {
    unknown += 1
    continue
  }
  if (!Array.isArray(entry.usableOn) || entry.usableOn.length === 0) {
    throw new Error(`Item ${entry.id} must have usableOn null or a non-empty array`)
  }
  for (const type of entry.usableOn) {
    if (!CANONICAL_TYPES.includes(type)) {
      throw new Error(`Item ${entry.id} has non-canonical usableOn type: ${type}`)
    }
    rowsToInsert.push([entry.id, type])
  }
  withRows += 1
}

if (withRows !== 208 || unknown !== 1) {
  throw new Error(`Expected 208 with usableOn and 1 unknown, got ${withRows} / ${unknown}`)
}

db.exec('BEGIN')
db.exec('DELETE FROM item_usable_on')
for (const [itemId, equipmentType] of rowsToInsert) {
  insert.run(itemId, equipmentType)
}
db.exec('COMMIT')

const rowCount = db.prepare('SELECT COUNT(*) AS n FROM item_usable_on').get().n
const solarRows = db
  .prepare(`SELECT COUNT(*) AS n FROM item_usable_on WHERE item_id = 'solar-transference'`)
  .get().n
if (solarRows !== 0) {
  throw new Error('solar-transference must have no usable_on rows')
}

const afterMetrics = db.prepare('SELECT COUNT(*) AS n FROM item_metrics').get().n
if (beforeMetrics !== afterMetrics) {
  throw new Error(`item_metrics row count changed: ${beforeMetrics} -> ${afterMetrics}`)
}

console.log(
  `Applied abyss usable_on: ${rowCount} rows for ${withRows} items (${unknown} unknown, solar-transference empty).`,
)

const rebuild = spawnSync('node', ['scripts/rebuild-item-search.mjs'], {
  cwd: repoRoot,
  stdio: 'inherit',
})
if (rebuild.status !== 0) {
  process.exit(rebuild.status ?? 1)
}