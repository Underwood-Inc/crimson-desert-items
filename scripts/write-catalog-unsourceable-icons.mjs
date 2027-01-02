/**
 * Report items still missing icons after build:catalog-database, with sourced search notes.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import {
  CRIMSON_DESERT_ICON_BASE,
  catalogIconFoldersForRow,
  crimsonDesertIconUrl,
} from './lib/fetchCatalog2Icons.mjs'
import { THGL_ICON_CDN_BASE } from './lib/iconAsset.mjs'

const dbPath = fileURLToPath(
  new URL('../public/data/crimson-desert-items.sqlite', import.meta.url),
)
const outPath = fileURLToPath(
  new URL('../data/scraped/catalog-unsourceable-icons.json', import.meta.url),
)

const db = new DatabaseSync(dbPath)
const rows = db
  .prepare(
    `SELECT id, name, category FROM items WHERE icon IS NULL OR TRIM(icon) = '' ORDER BY category, id`,
  )
  .all()

const byCategory = {}
for (const row of rows) {
  byCategory[row.category] = (byCategory[row.category] ?? 0) + 1
}

const payload = {
  generatedAt: new Date().toISOString(),
  emptyIconCount: rows.length,
  byCategory,
  items: rows.map((row) => {
    const source = db
      .prepare(
        `SELECT icon_file, collection, category AS sourceCategory FROM item_source_records WHERE item_id = ? ORDER BY CASE collection WHEN 'catalog_2' THEN 0 ELSE 1 END LIMIT 1`,
      )
      .get(row.id)
    const c2 = db
      .prepare(
        `SELECT category AS sourceCategory, icon_file AS iconFile FROM item_source_records WHERE item_id = ? AND collection = 'catalog_2'`,
      )
      .get(row.id)
    const crimsonDesertTried =
      source?.icon_file && c2
        ? catalogIconFoldersForRow({
            itemCategory: row.category,
            sourceCategory: c2.sourceCategory,
          }).map((folder) => crimsonDesertIconUrl(folder, source.icon_file))
        : []
    return {
      itemId: row.id,
      name: row.name,
      category: row.category,
      catalogIconFile: source?.icon_file ?? null,
      sourcesSearched: [
        `${CRIMSON_DESERT_ICON_BASE}/{folder}/{catalog_2.icon_file}`,
        'crimsondb.gg/images/items/{folder}/{hash}.webp (HEAD on each folder)',
        `${THGL_ICON_CDN_BASE}/i{gameKey}.webp (manifest + suffix ids + overrides)`,
        'thgl-prices.jsonl + thgl-item-index.json + slug href guesses',
        'catalog_2 icon_file peer map (syncItemIcons)',
        'variant stem icons (6+ digit game-key suffix ids)',
      ],
      urlsTried: [
        ...crimsonDesertTried,
        ...(row.id === 'propulsion-type-breathing-device'
          ? ['https://crimsondesert.th.gl/db/equipment/item_diving_propulsion_backpack']
          : []),
      ],
      note: source?.icon_file
        ? 'catalog_2 icon_file not returned from crimsondesert.gg/images/items after folder sweep.'
        : 'No catalog_2 icon_file; th.gl index and crimsondb item-keys have no matching page/key.',
    }
  }),
}

writeFileSync(outPath, JSON.stringify(payload, null, 2))
console.log(JSON.stringify({ emptyIconCount: payload.emptyIconCount, byCategory }, null, 2))