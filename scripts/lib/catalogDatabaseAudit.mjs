/**
 * Whole-database catalog integrity metrics (items + references).
 */
import { auditCatalogItemReferences, summarizeIssues } from './catalogItemIntegrity.mjs'
import { auditMissingItemIcons } from './syncItemIcons.mjs'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const GAME_KEYS_PATH = fileURLToPath(
  new URL('../../data/scraped/crimsondb-item-keys.json', import.meta.url),
)

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function auditMissingCoreItemFields(db) {
  const rows = db.prepare(`SELECT id, name, category, icon FROM items`).all()
  const issues = []
  for (const row of rows) {
    if (!row.name?.trim()) {
      issues.push({ kind: 'missing_name', item_id: row.id })
    }
    if (!row.category?.trim()) {
      issues.push({ kind: 'missing_category', item_id: row.id })
    }
    if (!row.icon?.trim()) {
      issues.push({ kind: 'missing_icon', item_id: row.id })
    }
  }
  return issues
}

/**
 * Game keys in repo vs items table (by slug in keys JSON or exact name).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function auditGameKeysCoverage(db, keysPath = GAME_KEYS_PATH) {
  const keys = JSON.parse(readFileSync(keysPath, 'utf8')).items ?? {}
  const itemIds = new Set(db.prepare('SELECT id FROM items').all().map((r) => r.id))
  const byName = new Map()
  for (const r of db.prepare('SELECT id, name FROM items').all()) {
    const k = r.name.trim().toLowerCase()
    if (!byName.has(k)) byName.set(k, [])
    byName.get(k).push(r.id)
  }

  const missing = []
  for (const [key, entry] of Object.entries(keys)) {
    if (entry.slug && itemIds.has(entry.slug)) continue
    if (entry.name && byName.has(entry.name.toLowerCase())) continue
    missing.push({ gameKey: key, slug: entry.slug ?? null, name: entry.name ?? null })
  }
  return missing
}

/**
 * item_source_records distinct item_ids not in items (should be zero).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function auditOrphanSourceRecords(db) {
  const orphans = db
    .prepare(
      `SELECT DISTINCT r.item_id
       FROM item_source_records r
       LEFT JOIN items i ON i.id = r.item_id
       WHERE r.item_id IS NOT NULL AND i.id IS NULL`,
    )
    .all()
  return orphans.map((r) => r.item_id)
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function auditCatalogDatabase(db) {
  const references = auditCatalogItemReferences(db)
  const icons = auditMissingItemIcons(db)
  const core = auditMissingCoreItemFields(db)
  const gameKeysMissing = auditGameKeysCoverage(db)
  const orphanSources = auditOrphanSourceRecords(db)

  const rawRecordCount = db.prepare('SELECT COUNT(DISTINCT item_id) AS n FROM item_source_records').get().n
  const itemCount = db.prepare('SELECT COUNT(*) AS n FROM items').get().n

  return {
    itemCount,
    rawDistinctItemIds: rawRecordCount,
    references: summarizeIssues(references.issues),
    referenceIssues: references.issues,
    icons,
    coreFieldIssues: core,
    gameKeysMissing,
    orphanSourceItemIds: orphanSources,
  }
}

export function summarizeAuditForReport(audit) {
  const coreByKind = {}
  for (const issue of audit.coreFieldIssues) {
    coreByKind[issue.kind] = (coreByKind[issue.kind] ?? 0) + 1
  }
  return {
    itemCount: audit.itemCount,
    rawDistinctItemIds: audit.rawDistinctItemIds,
    unresolvedReferences: audit.references.total,
    referencesByKind: audit.references.byKind,
    icons: audit.icons,
    coreFieldIssuesByKind: coreByKind,
    gameKeysMissingCount: audit.gameKeysMissing.length,
    orphanSourceCount: audit.orphanSourceItemIds.length,
  }
}