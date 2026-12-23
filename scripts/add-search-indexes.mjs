import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)

const before = db.prepare('SELECT COUNT(*) AS n FROM items').get()
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_items_rarity ON items(rarity);
  CREATE INDEX IF NOT EXISTS idx_items_tier ON items(tier);
  CREATE INDEX IF NOT EXISTS idx_items_subcategory ON items(subcategory);
  CREATE INDEX IF NOT EXISTS idx_item_usable_by_character ON item_usable_by(character);
`)
const after = db.prepare('SELECT COUNT(*) AS n FROM items').get()
const schema = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()

if (before?.n !== after?.n) {
  throw new Error(`Item count changed while adding indexes: ${before?.n} -> ${after?.n}`)
}

console.log(
  JSON.stringify(
    {
      itemCount: after?.n ?? 0,
      schemaVersion: schema?.value ?? null,
      indexes: db
        .prepare(
          `SELECT name FROM sqlite_master
           WHERE type = 'index' AND name IN (
             'idx_items_rarity',
             'idx_items_tier',
             'idx_items_subcategory',
             'idx_item_usable_by_character',
             'idx_items_category',
             'idx_item_metrics_metric'
           )
           ORDER BY name`,
        )
        .all(),
    },
    null,
    2,
  ),
)
