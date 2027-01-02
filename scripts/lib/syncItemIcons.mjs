/**
 * Fill items.icon from catalog_2 icon_file using paths already used by other items (same icon_file).
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PUBLIC_ROOT = fileURLToPath(new URL('../../public', import.meta.url))

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function buildCatalogIconFileMap(db) {
  const map = new Map()
  for (const row of db
    .prepare(
      `SELECT r.icon_file, i.icon
       FROM items i
       JOIN item_source_records r ON r.item_id = i.id AND r.collection = 'catalog_2'
       WHERE i.icon IS NOT NULL AND TRIM(i.icon) != ''
         AND r.icon_file IS NOT NULL AND TRIM(r.icon_file) != ''`,
    )
    .all()) {
    if (!map.has(row.icon_file)) {
      map.set(row.icon_file, row.icon)
    }
  }
  return map
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function auditMissingItemIcons(db) {
  const rows = db.prepare(`SELECT id, name, icon FROM items`).all()
  let emptyIcon = 0
  let missingFile = 0
  let ok = 0
  const emptyIds = []
  for (const row of rows) {
    const icon = row.icon?.trim()
    if (!icon) {
      emptyIcon += 1
      emptyIds.push(row.id)
      continue
    }
    const rel = icon.startsWith('icons/') ? icon : `icons/${icon}`
    if (!existsSync(`${PUBLIC_ROOT}/${rel}`)) {
      missingFile += 1
      continue
    }
    ok += 1
  }
  return { total: rows.length, emptyIcon, missingFile, ok, emptyIds }
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
/**
 * Variants inherit the base item's icon path (same sourced asset, not a UI fallback).
 * @param {import('node:sqlite').DatabaseSync} db
 */
/** Base rows inherit an icon from a keyed variant sibling (same stem id + game-key suffix). */
export function applyVariantStemIcons(db, options = {}) {
  const before = auditMissingItemIcons(db)
  const update = db.prepare(`UPDATE items SET icon = ? WHERE id = ?`)
  let updated = 0
  for (const row of db
    .prepare(
      `SELECT id, icon FROM items WHERE icon IS NOT NULL AND TRIM(icon) != '' AND id GLOB '*-[0-9][0-9][0-9][0-9][0-9][0-9]'`,
    )
    .all()) {
    const stem = row.id.replace(/-\d{6,}$/u, '')
    const parent = db.prepare(`SELECT icon FROM items WHERE id = ?`).get(stem)
    if (parent?.icon?.trim()) continue
    const rel = row.icon.startsWith('icons/') ? row.icon : `icons/${row.icon}`
    if (!existsSync(`${PUBLIC_ROOT}/${rel}`)) continue
    if (!options.dryRun) {
      update.run(rel, stem)
    }
    updated += 1
  }
  const after = options.dryRun ? before : auditMissingItemIcons(db)
  return { before, after, updated }
}

export function applyVariantItemIcons(db, options = {}) {
  const before = auditMissingItemIcons(db)
  const update = db.prepare(`UPDATE items SET icon = ? WHERE id = ?`)
  let updated = 0
  for (const row of db
    .prepare(
      `SELECT id, variant_of FROM items WHERE (icon IS NULL OR TRIM(icon) = '') AND variant_of IS NOT NULL AND TRIM(variant_of) != ''`,
    )
    .all()) {
    const parent = db.prepare(`SELECT icon FROM items WHERE id = ?`).get(row.variant_of)
    const icon = parent?.icon?.trim()
    if (!icon) continue
    const rel = icon.startsWith('icons/') ? icon : `icons/${icon}`
    if (!existsSync(`${PUBLIC_ROOT}/${rel}`)) continue
    if (!options.dryRun) {
      update.run(rel, row.id)
    }
    updated += 1
  }
  const after = options.dryRun ? before : auditMissingItemIcons(db)
  return { before, after, updated }
}

export function applySyncItemIconsFromSource(db, options = {}) {
  const iconFileMap = buildCatalogIconFileMap(db)
  const before = auditMissingItemIcons(db)

  const update = db.prepare(`UPDATE items SET icon = ? WHERE id = ?`)
  let updated = 0
  let unmappedIconFiles = new Set()

  for (const row of db
    .prepare(`SELECT id FROM items WHERE icon IS NULL OR TRIM(icon) = ''`)
    .all()) {
    const source = db
      .prepare(
        `SELECT icon_file FROM item_source_records
         WHERE item_id = ? AND collection = 'catalog_2'
           AND icon_file IS NOT NULL AND TRIM(icon_file) != ''`,
      )
      .get(row.id)
    if (!source?.icon_file) continue
    const icon = iconFileMap.get(source.icon_file)
    if (!icon) {
      unmappedIconFiles.add(source.icon_file)
      continue
    }
    const rel = icon.startsWith('icons/') ? icon : `icons/${icon}`
    if (!existsSync(new URL(`../../public/${rel}`, import.meta.url))) continue
    if (!options.dryRun) {
      update.run(icon, row.id)
    }
    updated += 1
  }

  const after = options.dryRun ? before : auditMissingItemIcons(db)
  return {
    before,
    after,
    updated,
    iconFileMapSize: iconFileMap.size,
    unmappedIconFileCount: unmappedIconFiles.size,
    unmappedIconFiles: [...unmappedIconFiles].sort(),
  }
}