import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)

function concat(sql, ...params) {
  const row = db.prepare(sql).get(...params)
  return row?.text ?? ''
}

db.exec('DROP TABLE IF EXISTS item_search')
db.exec(`
  CREATE VIRTUAL TABLE item_search USING fts5(
    item_id UNINDEXED,
    name,
    summary,
    category,
    subcategory,
    rarity,
    tier,
    icon,
    usable_by,
    effects,
    effect_categories,
    metrics,
    abyss,
    refinement,
    acquisition,
    acquisition_fields
  )
`)

const items = db.prepare(`
  SELECT id, name, summary, category, subcategory, rarity, tier, icon
  FROM items
  ORDER BY id
`).all()

const insert = db.prepare(`
  INSERT INTO item_search (
    item_id, name, summary, category, subcategory, rarity, tier, icon,
    usable_by, effects, effect_categories, metrics, abyss, refinement,
    acquisition, acquisition_fields
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`)

db.exec('BEGIN')
for (const item of items) {
  const usableBy = concat(
    `SELECT GROUP_CONCAT(character, ' ') AS text
     FROM (
       SELECT character FROM item_usable_by WHERE item_id = ? ORDER BY character
     )`,
    item.id,
  )
  const effects = concat(
    `SELECT GROUP_CONCAT(name, ' ') AS text
     FROM (
       SELECT name FROM item_effects WHERE item_id = ? ORDER BY position
     )`,
    item.id,
  )
  const effectCategories = concat(
    `SELECT GROUP_CONCAT(category, ' ') AS text
     FROM (
       SELECT category FROM item_effects
       WHERE item_id = ? AND category IS NOT NULL AND category != ''
       ORDER BY position
     )`,
    item.id,
  )
  const metrics = concat(
    `SELECT GROUP_CONCAT(text, ' ') AS text
     FROM (
       SELECT m.key || ' ' || m.label || ' ' || m.unit || ' ' || m.metric_group AS text
       FROM item_metrics im
       JOIN metrics m ON m.key = im.metric_key
       WHERE im.item_id = ?
       ORDER BY m.key
     )`,
    item.id,
  )
  const abyss = concat(
    `SELECT GROUP_CONCAT(text, ' ') AS text
     FROM (
       SELECT trim(ifnull(name, '') || ' ' || ifnull(effect, '')) AS text
       FROM abyss_preslotted
       WHERE item_id = ?
       ORDER BY position
     )`,
    item.id,
  )
  const refinement = concat(
    `SELECT GROUP_CONCAT(text, ' ') AS text FROM (
       SELECT stat_key AS text FROM refinement_stats WHERE item_id = ?
       UNION ALL
       SELECT name AS text FROM refinement_materials WHERE item_id = ?
     )`,
    item.id,
    item.id,
  )
  const acquisition = concat(
    `SELECT GROUP_CONCAT(summary, ' ') AS text
     FROM (
       SELECT summary FROM acquisitions
       WHERE item_id = ? AND summary IS NOT NULL AND summary != ''
       ORDER BY position
     )`,
    item.id,
  )
  const acquisitionFields = concat(
    `SELECT GROUP_CONCAT(text, ' ') AS text FROM (
       SELECT trim(
         type || ' ' || ifnull(station, '') || ' ' || ifnull(blueprint, '')
       ) AS text
       FROM acquisitions
       WHERE item_id = ?
       UNION ALL
       SELECT trim(
         ifnull(d.kind, '') || ' ' || ifnull(d.name, '') || ' ' ||
         ifnull(d.detail, '') || ' ' || ifnull(d.rate, '') || ' ' ||
         ifnull(d.chance, '')
       ) AS text
       FROM acquisitions a
       JOIN acquisition_details d ON d.acquisition_id = a.id
       WHERE a.item_id = ?
     )`,
    item.id,
    item.id,
  )

  insert.run(
    item.id,
    `${item.id} ${item.name}`,
    item.summary ?? '',
    item.category ?? '',
    item.subcategory ?? '',
    item.rarity ?? '',
    item.tier ?? '',
    item.icon ?? '',
    usableBy,
    effects,
    effectCategories,
    metrics,
    abyss,
    refinement,
    acquisition,
    acquisitionFields,
  )
}
db.exec('COMMIT')
db.exec('INSERT INTO item_search(item_search) VALUES (\'optimize\')')
db.exec('VACUUM')

const count = db.prepare('SELECT COUNT(*) AS n FROM item_search').get()
console.log(`Rebuilt item_search for ${count.n} items.`)
db.close()
