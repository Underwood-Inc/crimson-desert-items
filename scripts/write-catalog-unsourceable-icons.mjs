/**
 * Report items still missing icons after build:catalog-database, with sourced search notes.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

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
        `SELECT icon_file, collection FROM item_source_records WHERE item_id = ? ORDER BY CASE collection WHEN 'catalog_2' THEN 0 ELSE 1 END LIMIT 1`,
      )
      .get(row.id)
    return {
      itemId: row.id,
      name: row.name,
      category: row.category,
      catalogIconFile: source?.icon_file ?? null,
      sourcesSearched: [
        'crimsondb-item-keys.json (1231 keys)',
        'thgl-prices.jsonl + thgl-item-index.json',
        'thgl-vendor-stock.jsonl',
        'external-price-merge-report.json (gaming.tools sell)',
        'cdn.th.gl/crimson-desert/icons/db/i{gameKey}.webp (suffix id + CrimsonDB keys)',
        'thgl page HTML + Playwright network capture (batch-resolve-missing-icons-playwright.mjs)',
        'catalog_2 icon_file peer map (syncItemIcons)',
      ],
      note:
        source?.icon_file && !row.id.match(/-\d{6,}$/)
          ? 'Unique catalog_2 icon_file with no peer row and no th.gl/gaming.tools page match in scraped indexes.'
          : 'No th.gl page, CDN game key, or vendor href match in scraped game-data inputs.',
    }
  }),
}

writeFileSync(outPath, JSON.stringify(payload, null, 2))
console.log(JSON.stringify({ emptyIconCount: payload.emptyIconCount, byCategory }, null, 2))