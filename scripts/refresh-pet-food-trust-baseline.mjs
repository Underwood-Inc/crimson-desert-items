/**
 * Snapshot catalog_1 "Food's Trust Points" lines_json before pet-trust merge (group expansions).
 * Re-run after a full catalog SQLite restore from upstream.
 */
import { DatabaseSync } from 'node:sqlite'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const outPath = fileURLToPath(
  new URL('../data/scraped/pet-food-trust-section-baseline.json', import.meta.url),
)

const db = new DatabaseSync(dbPath)
const rows = db
  .prepare(
    `SELECT item_id, lines_json, links_json, line_count
     FROM item_sections
     WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%'`,
  )
  .all()

const sections = {}
for (const row of rows) {
  sections[row.item_id] = {
    lines: JSON.parse(row.lines_json ?? '[]'),
    links: JSON.parse(row.links_json ?? '[]'),
    line_count: row.line_count,
  }
}

writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedFrom: dbPath,
      generatedAt: new Date().toISOString(),
      petCount: rows.length,
      sections,
    },
    null,
    0,
  ),
)
console.log(`Wrote ${rows.length} pet food sections to ${outPath}`)