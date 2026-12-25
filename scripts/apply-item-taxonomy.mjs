/**
 * Apply catalog taxonomy fixes to public/data/crimson-desert-items.sqlite.
 * - Strip scraped UI badge junk (NEW, HOT, …) mistaken for subcategory on th.gl listings.
 * - Assign subcategory "Fish" to THGL-sourced fish materials, fish consumables, and listed fish goods.
 * - Refresh categories.item_count and rebuild FTS (item_search).
 *
 * Preserves item_metrics rows and item prices (script only touches items.subcategory + categories counts).
 */
import { DatabaseSync } from 'node:sqlite'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { allFishSubcategoryNames } from './lib/fishTaxonomy.mjs'
import {
  isAlchemyConsumableName,
  isScrapedSubcategoryBadge,
  SCRAPED_SUBCATEGORY_BADGES,
} from './lib/taxonomyNormalization.mjs'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)

const fishNames = allFishSubcategoryNames()
const beforeMetrics = db.prepare('SELECT COUNT(*) AS n FROM item_metrics').get().n
const priceFingerprint = db
  .prepare(
    `SELECT COUNT(*) AS n, COALESCE(SUM(sell_price), 0) AS sell_sum, COALESCE(SUM(buy_price), 0) AS buy_sum FROM items`,
  )
  .get()

const updateFish = db.prepare(
  `UPDATE items SET subcategory = 'Fish'
   WHERE name = ? COLLATE NOCASE
     AND category IN ('materials', 'consumables')
     AND (subcategory IS NULL OR subcategory = '' OR subcategory IN ('NEW', 'Alchemy') OR subcategory != 'Fish')`,
)

const clearMountFish = db.prepare(
  `UPDATE items SET subcategory = NULL WHERE category = 'mounts' AND subcategory = 'Fish'`,
)

const badgePlaceholders = SCRAPED_SUBCATEGORY_BADGES.map(() => '?').join(', ')
const badgeRows = db
  .prepare(
    `SELECT id, category, subcategory, name FROM items WHERE subcategory IN (${badgePlaceholders})`,
  )
  .all(...SCRAPED_SUBCATEGORY_BADGES)

const setSubcategory = db.prepare(`UPDATE items SET subcategory = ? WHERE id = ?`)
const clearSubcategory = db.prepare(`UPDATE items SET subcategory = NULL WHERE id = ?`)

db.exec('BEGIN')
let badgeNormalized = 0
for (const row of badgeRows) {
  if (!isScrapedSubcategoryBadge(row.subcategory)) continue
  if (row.category === 'consumables' && isAlchemyConsumableName(row.name)) {
    setSubcategory.run('Alchemy', row.id)
  } else {
    clearSubcategory.run(row.id)
  }
  badgeNormalized += 1
}
console.log(
  `Normalized ${badgeNormalized} rows with scraped badge subcategories (${SCRAPED_SUBCATEGORY_BADGES.join(', ')}).`,
)

clearMountFish.run()
let fishTagged = 0
for (const name of fishNames) {
  const result = updateFish.run(name)
  fishTagged += result.changes
}
db.exec(`UPDATE categories SET item_count = (SELECT COUNT(*) FROM items WHERE items.category = categories.key)`)
db.exec('COMMIT')

const afterMetrics = db.prepare('SELECT COUNT(*) AS n FROM item_metrics').get().n
const afterPrice = db
  .prepare(
    `SELECT COUNT(*) AS n, COALESCE(SUM(sell_price), 0) AS sell_sum, COALESCE(SUM(buy_price), 0) AS buy_sum FROM items`,
  )
  .get()

if (beforeMetrics !== afterMetrics) {
  throw new Error(`item_metrics row count changed: ${beforeMetrics} -> ${afterMetrics}`)
}
if (
  priceFingerprint.n !== afterPrice.n ||
  priceFingerprint.sell_sum !== afterPrice.sell_sum ||
  priceFingerprint.buy_sum !== afterPrice.buy_sum
) {
  throw new Error('Item price fingerprint changed unexpectedly')
}

const fishCount = db.prepare(`SELECT COUNT(*) AS n FROM items WHERE subcategory = 'Fish'`).get().n
console.log(`Tagged ${fishTagged} item rows with subcategory Fish (${fishCount} total Fish items).`)
console.log(`Fish name list size (THGL-sourced): ${fishNames.length}`)

const rebuild = spawnSync('node', ['scripts/rebuild-item-search.mjs'], {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  stdio: 'inherit',
})
if (rebuild.status !== 0) {
  process.exit(rebuild.status ?? 1)
}