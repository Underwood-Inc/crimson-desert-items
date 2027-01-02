/**
 * Download catalog_2 icon_file assets from crimsondesert.gg (same host as catalog_2 scrape).
 */
import { fileURLToPath } from 'node:url'
import { auditMissingItemIcons } from './syncItemIcons.mjs'
import { fetchUrlBytes, installIconBytes } from './iconAsset.mjs'

export const CRIMSON_DESERT_ICON_BASE = 'https://crimsondesert.gg/images/items'

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  Referer: 'https://crimsondesert.gg/database',
}

const FOLDER_BY_CATEGORY = {
  materials: 'materials',
  miscellaneous: 'misc_items',
  armor: 'armor',
  consumables: 'consumables',
  weapons: 'weapons',
  tools: 'tools',
  ammunition: 'ammunition',
  accessories: 'accessories',
  shields: 'shields',
  mounts: 'mounts',
  pets: 'pets',
  'abyss-gear': 'abyss_gears',
  mount_gear: 'mount_gear',
}

const ALL_FOLDERS = [...new Set(Object.values(FOLDER_BY_CATEGORY))]

export function catalogIconFoldersForRow(row) {
  const fromC2 = FOLDER_BY_CATEGORY[row.sourceCategory?.trim() ?? '']
  const fromItem = FOLDER_BY_CATEGORY[row.itemCategory?.trim() ?? '']
  return [...new Set([fromC2, fromItem, ...ALL_FOLDERS].filter(Boolean))]
}

export function crimsonDesertIconUrl(folder, iconFile) {
  const file = String(iconFile ?? '').trim()
  if (!file) return null
  return `${CRIMSON_DESERT_ICON_BASE}/${folder}/${file}`
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export async function applyCatalog2IconsFromCrimsonDesert(db, options = {}) {
  const before = auditMissingItemIcons(db)
  const rows = db
    .prepare(
      `SELECT i.id, i.category AS itemCategory, r.category AS sourceCategory, r.icon_file AS iconFile
       FROM items i
       JOIN item_source_records r ON r.item_id = i.id AND r.collection = 'catalog_2'
       WHERE (i.icon IS NULL OR TRIM(i.icon) = '')
         AND r.icon_file IS NOT NULL AND TRIM(r.icon_file) != ''`,
    )
    .all()

  const update = db.prepare(`UPDATE items SET icon = ? WHERE id = ?`)
  let downloaded = 0
  let updated = 0
  const failed = []

  for (const row of rows) {
    const iconFile = row.iconFile.trim()
    let bytes = null
    let resolvedUrl = null
    for (const folder of catalogIconFoldersForRow(row)) {
      const url = crimsonDesertIconUrl(folder, iconFile)
      const got = await fetchUrlBytes(url, {
        timeoutMs: options.timeoutMs ?? 60_000,
        headers: FETCH_HEADERS,
      })
      if (got.ok) {
        bytes = got.bytes
        resolvedUrl = url
        break
      }
    }
    if (!bytes) {
      failed.push({ itemId: row.id, iconFile, folders: catalogIconFoldersForRow(row) })
      continue
    }
    const rel = installIconBytes(bytes, { dryRun: options.dryRun })
    if (!options.dryRun) {
      update.run(rel, row.id)
    }
    downloaded += 1
    updated += 1
    if (options.verbose) {
      console.log('catalog2 icon', row.id, resolvedUrl, '->', rel)
    }
  }

  const after = options.dryRun ? before : auditMissingItemIcons(db)
  return { before, after, downloaded, updated, failed, failedCount: failed.length }
}