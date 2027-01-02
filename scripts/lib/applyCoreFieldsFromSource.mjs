import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DEFAULT_LOG_PATH = fileURLToPath(
  new URL('../../data/scraped/catalog-core-field-backfill-log.jsonl', import.meta.url),
)

/**
 * Fill missing core item fields from item_source_records (catalog_2 preferred).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function applyCoreFieldsFromSource(db, options = {}) {
  const rows = db.prepare(`SELECT id, name, category, rarity, tier, description, summary FROM items`).all()
  const sourceStmt = db.prepare(
    `SELECT collection, name, category, rarity, tier, description
     FROM item_source_records WHERE item_id = ? ORDER BY CASE collection WHEN 'catalog_2' THEN 0 WHEN 'catalog_1' THEN 1 ELSE 2 END`,
  )
  const update = db.prepare(
    `UPDATE items SET name = ?, category = ?, rarity = ?, tier = ?, description = ?, summary = ? WHERE id = ?`,
  )
  let updated = 0
  const logPath = options.logPath ?? DEFAULT_LOG_PATH
  const logEntries = []
  for (const row of rows) {
    const sources = sourceStmt.all(row.id)
    const source = sources.find((s) => s.name || s.category) ?? sources[0]
    if (!source) continue
    const name = row.name?.trim() || source.name?.trim()
    const category = row.category?.trim() || source.category?.trim()
    const rarity = row.rarity?.trim() || source.rarity?.trim() || row.rarity
    const tier = row.tier?.trim() || source.tier?.trim() || row.tier
    const description = row.description?.trim() || source.description?.trim() || row.description
    const summary = row.summary?.trim() || description?.slice(0, 240) || row.summary
  const fields = [
      ['name', row.name, name ?? row.name, source.name],
      ['category', row.category, category ?? row.category, source.category],
      ['rarity', row.rarity, rarity ?? null, source.rarity],
      ['tier', row.tier, tier ?? null, source.tier],
      ['description', row.description, description ?? '', source.description],
      ['summary', row.summary, summary ?? '', source.description?.slice(0, 240)],
    ]
    const changes = fields.filter(([field, oldVal, newVal]) => {
      const o = oldVal?.trim?.() ?? oldVal ?? ''
      const n = newVal?.trim?.() ?? newVal ?? ''
      return o !== n
    })
    if (changes.length === 0) continue
    if (!options.dryRun) {
      update.run(
        name ?? row.name,
        category ?? row.category,
        rarity ?? null,
        tier ?? null,
        description ?? '',
        summary ?? '',
        row.id,
      )
    }
    for (const [field, oldVal, newVal, sourceVal] of changes) {
      logEntries.push({
        itemId: row.id,
        field,
        old: oldVal ?? null,
        new: newVal ?? null,
        sourceCollection: source.collection,
        sourceValue: sourceVal ?? null,
      })
    }
    updated += 1
  }
  if (!options.dryRun && logEntries.length > 0) {
    mkdirSync(fileURLToPath(new URL('../data/scraped', import.meta.url)), { recursive: true })
    writeFileSync(logPath, logEntries.map((e) => JSON.stringify(e)).join('\n') + '\n', 'utf8')
  }
  return { coreFieldUpdates: updated, logPath, logEntryCount: logEntries.length }
}