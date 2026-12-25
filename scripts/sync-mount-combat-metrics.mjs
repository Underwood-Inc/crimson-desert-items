/**
 * Extract mount combat/mobility stats from catalog_1 sections into item_metrics.
 * Run: node scripts/sync-mount-combat-metrics.mjs && node scripts/rebuild-item-search.mjs
 */
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import {
  MOUNT_PET_METRIC_DEFINITIONS,
  isMountCombatStatSection,
  parseMountCombatSectionMetrics,
} from '../src/molecules/catalog/mountPetSectionMetrics.ts'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)

const insertMetric = db.prepare(`
  INSERT OR IGNORE INTO metrics (key, label, unit, metric_group, higher_is_better, item_count)
  VALUES (?, ?, ?, ?, ?, 0)
`)

for (const metric of MOUNT_PET_METRIC_DEFINITIONS) {
  insertMetric.run(
    metric.key,
    metric.label,
    metric.unit,
    metric.metric_group,
    metric.higher_is_better,
  )
}

const sections = db
  .prepare(
    `SELECT s.item_id, s.lines_json, i.category
     FROM item_sections s
     JOIN items i ON i.id = s.item_id
     WHERE s.collection = 'catalog_1'
       AND i.category IN ('mounts', 'pets')`,
  )
  .all()

const upsert = db.prepare(`
  INSERT INTO item_metrics (item_id, metric_key, base_value, max_value)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(item_id, metric_key) DO UPDATE SET
    base_value = excluded.base_value,
    max_value = excluded.max_value
`)

let itemsUpdated = 0
let metricRows = 0

db.exec('BEGIN')
for (const row of sections) {
  let tokens
  try {
    tokens = JSON.parse(row.lines_json)
  } catch {
    continue
  }
  if (!Array.isArray(tokens) || !isMountCombatStatSection(tokens)) continue
  const values = parseMountCombatSectionMetrics(tokens)
  if (Object.keys(values).length === 0) continue
  let wrote = false
  for (const [metricKey, value] of Object.entries(values)) {
    upsert.run(row.item_id, metricKey, value, value)
    metricRows += 1
    wrote = true
  }
  if (wrote) itemsUpdated += 1
}

db.exec(`
  UPDATE metrics
  SET item_count = (
    SELECT COUNT(DISTINCT item_id)
    FROM item_metrics
    WHERE metric_key = metrics.key
  )
`)
db.exec('COMMIT')

console.log(
  JSON.stringify(
    {
      itemsWithMountMetrics: itemsUpdated,
      itemMetricRowsWritten: metricRows,
      metricsDefined: MOUNT_PET_METRIC_DEFINITIONS.map((m) => m.key),
    },
    null,
    2,
  ),
)

const rebuild = spawnSync(process.execPath, ['scripts/rebuild-item-search.mjs'], {
  stdio: 'inherit',
  cwd: fileURLToPath(new URL('..', import.meta.url)),
})
if (rebuild.status !== 0) {
  process.exit(rebuild.status ?? 1)
}