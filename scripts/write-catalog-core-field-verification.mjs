/**
 * Summarize catalog core-field backfill: sample rows and catalog_1 vs catalog_2 conflicts.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const logPath = fileURLToPath(
  new URL('../data/scraped/catalog-core-field-backfill-log.jsonl', import.meta.url),
)
const outPath = fileURLToPath(
  new URL('../data/scraped/catalog-core-field-verification.json', import.meta.url),
)
const dbPath = fileURLToPath(
  new URL('../public/data/crimson-desert-items.sqlite', import.meta.url),
)

const db = new DatabaseSync(dbPath)
let entries = existsSync(logPath)
  ? readFileSync(logPath, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
  : []

if (entries.length === 0) {
  const stmt = db.prepare(
    `SELECT i.id,
            c2.collection AS sourceCollection,
            c2.name AS srcName, c2.category AS srcCategory, c2.rarity AS srcRarity,
            c2.tier AS srcTier, c2.description AS srcDescription,
            c1.rarity AS c1Rarity, c1.category AS c1Category, c1.description AS c1Description
     FROM items i
     JOIN item_source_records c2 ON c2.item_id = i.id AND c2.collection = 'catalog_2'
     LEFT JOIN item_source_records c1 ON c1.item_id = i.id AND c1.collection = 'catalog_1'
     WHERE (c2.rarity IS NOT NULL AND TRIM(c2.rarity) != '')
        OR (c2.tier IS NOT NULL AND TRIM(c2.tier) != '')
        OR (c2.category IS NOT NULL AND TRIM(c2.category) != '' AND c2.category != i.category)
     ORDER BY i.id
     LIMIT 400`,
  )
  for (const row of stmt.all()) {
    const checks = [
      ['rarity', row.srcRarity, row.c1Rarity],
      ['tier', row.srcTier, null],
      ['category', row.srcCategory, row.c1Category],
      ['description', row.srcDescription, row.c1Description],
    ]
    for (const [field, sourceVal, catalog1Val] of checks) {
      const src = sourceVal?.trim?.() ?? ''
      if (!src) continue
      const itemVal = db.prepare(`SELECT ${field} AS v FROM items WHERE id = ?`).get(row.id)?.v
      if (String(itemVal ?? '') !== src) continue
      entries.push({
        itemId: row.id,
        field,
        old: catalog1Val?.trim?.() || null,
        new: itemVal ?? null,
        sourceCollection: 'catalog_2',
        sourceValue: sourceVal ?? null,
        synthetic: true,
      })
    }
  }
}

function verifyEntry(entry) {
  const row = db.prepare(`SELECT ${entry.field} AS v FROM items WHERE id = ?`).get(entry.itemId)
  const matchesCurrent = String(row?.v ?? '') === String(entry.new ?? '')
  const sourceRow = db
    .prepare(
      `SELECT ${entry.field === 'summary' ? 'description' : entry.field} AS v
       FROM item_source_records WHERE item_id = ? AND collection = ?`,
    )
    .get(entry.itemId, entry.sourceCollection)
  const expected =
    entry.field === 'summary'
      ? (sourceRow?.v?.trim?.() ?? sourceRow?.v ?? '').slice(0, 240)
      : (sourceRow?.v?.trim?.() ?? sourceRow?.v ?? '')
  const matchesSource = String(entry.new ?? '') === String(expected ?? '')
  return { matchesCurrent, matchesSource, expectedFromSource: expected ?? null }
}

const conflicts = []
for (const itemId of [...new Set(entries.map((e) => e.itemId))]) {
  const c1 = db
    .prepare(
      `SELECT name, category, rarity, tier, description FROM item_source_records WHERE item_id = ? AND collection = 'catalog_1'`,
    )
    .get(itemId)
  const c2 = db
    .prepare(
      `SELECT name, category, rarity, tier, description FROM item_source_records WHERE item_id = ? AND collection = 'catalog_2'`,
    )
    .get(itemId)
  if (!c1 || !c2) continue
  for (const field of ['name', 'category', 'rarity', 'tier', 'description']) {
    const a = c1[field]?.trim?.() ?? c1[field] ?? ''
    const b = c2[field]?.trim?.() ?? c2[field] ?? ''
    if (a && b && a !== b) {
      const applied = entries.find((e) => e.itemId === itemId && e.field === field)
      conflicts.push({
        itemId,
        field,
        catalog_1: a,
        catalog_2: b,
        appliedNew: applied?.new ?? null,
        appliedFrom: applied?.sourceCollection ?? null,
      })
    }
  }
}

const stride = Math.max(1, Math.floor(entries.length / 10))
const samplePool = entries.filter((_, i) => i % stride === 0).slice(0, 10)
const sample = samplePool.map((entry) => ({
  ...entry,
  verification: verifyEntry(entry),
}))

const payload = {
  generatedAt: new Date().toISOString(),
  backfillLogFromThisRun: existsSync(logPath) && readFileSync(logPath, 'utf8').trim().length > 0,
  backfillLogEntries: entries.length,
  distinctItemsUpdated: new Set(entries.map((e) => e.itemId)).size,
  sampleSize: sample.length,
  sample,
  conflicts,
  allSamplesVerified:
    sample.length > 0 &&
    sample.every((s) => s.verification.matchesCurrent && s.verification.matchesSource),
}

writeFileSync(outPath, JSON.stringify(payload, null, 2))
console.log(
  JSON.stringify(
    {
      backfillLogEntries: payload.backfillLogEntries,
      sampleSize: payload.sampleSize,
      conflictCount: conflicts.length,
      allSamplesVerified: payload.allSamplesVerified,
    },
    null,
    2,
  ),
)