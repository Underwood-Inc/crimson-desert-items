/**
 * Print a factual taxonomy + @-tag audit (JSON to stdout). Node only.
 */
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  allFishSubcategoryNames,
  fishConsumableNamesFromIndex,
  fishMaterialNamesFromIndex,
} from './lib/fishTaxonomy.mjs'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)

const categories = db.prepare('SELECT key, item_count FROM categories ORDER BY key').all()
const itemTotal = db.prepare('SELECT COUNT(*) AS n FROM items').get().n

const subcategories = db
  .prepare(
    `SELECT category, COALESCE(subcategory, '') AS subcategory, COUNT(*) AS count
     FROM items GROUP BY category, subcategory ORDER BY category, subcategory`,
  )
  .all()

const tiers = db
  .prepare(`SELECT COALESCE(tier, '') AS tier, COUNT(*) AS count FROM items GROUP BY tier ORDER BY count DESC`)
  .all()

const fishInDb = db.prepare(`SELECT id, name, category, subcategory FROM items WHERE subcategory = 'Fish' ORDER BY name`).all()
const fishSourceMaterials = fishMaterialNamesFromIndex()
const fishSourceConsumables = fishConsumableNamesFromIndex()
const fishSourceAll = allFishSubcategoryNames()

const missingFish = fishSourceAll.filter(
  (name) => !db.prepare('SELECT 1 FROM items WHERE name = ? COLLATE NOCASE').get(name),
)

const metricsCount = db.prepare('SELECT COUNT(*) AS n FROM metrics').get().n
const itemMetricsRows = db.prepare('SELECT COUNT(*) AS n FROM item_metrics').get().n
const mountHealth = db
  .prepare(
    `SELECT COUNT(*) AS n FROM items i
     INNER JOIN item_metrics im ON im.item_id = i.id AND im.metric_key = 'health'
     WHERE i.category = 'mounts'`,
  )
  .get().n

const atTags = {
  categoryAliases: {
    abyss: 'abyss_gear',
    accessories: 'accessories',
    ammo: 'ammunition',
    armor: 'armor',
    consumables: 'consumables',
    materials: 'materials',
    misc: 'miscellaneous',
    mounts: 'mounts',
    mountgear: 'mount_gear',
    pets: 'pets',
    shields: 'shields',
    tools: 'tools',
    weapons: 'weapons',
  },
  virtualTags: [
    { tag: '@fish', resolvesTo: "subcategory = 'Fish'" },
    { tag: '@fishing', resolvesTo: 'tools + Fishing Rod subcategory' },
    { tag: '@food', resolvesTo: 'consumables excluding Alchemy subcategory' },
    { tag: '@potions', resolvesTo: 'consumables + Alchemy subcategory' },
    { tag: '@recipes', resolvesTo: "name starts with 'Recipe:'" },
    { tag: '@blueprints', resolvesTo: "name starts with 'Blueprint:'" },
    { tag: '@quest', resolvesTo: 'is_quest_reward = 1' },
  ],
  nativeFacets: [
    'category keys and display labels',
    'all subcategory strings (121+ pairs)',
    'metrics (69)',
    'rarity',
    'tier / item type',
    'usable character',
  ],
}

const report = {
  generatedAt: new Date().toISOString(),
  itemTotal,
  metricsDefined: metricsCount,
  itemMetricsRows,
  mountCombatHealthMetricRows: mountHealth,
  categories: categories.map((row) => ({ key: row.key, itemCount: row.item_count })),
  subcategoryRows: subcategories.length,
  subcategories: subcategories.map((row) => ({
    category: row.category,
    subcategory: row.subcategory || null,
    count: row.count,
  })),
  itemTypesByTier: tiers.map((row) => ({
    tier: row.tier || null,
    count: row.count,
  })),
  materialsCategoryExists: categories.some((row) => row.key === 'materials'),
  atTags,
  fish: {
    thglSourceMaterialNames: fishSourceMaterials.length,
    thglSourceConsumableNames: fishSourceConsumables.length,
    thglSourceUniqueNames: fishSourceAll.length,
    dbFishSubcategoryCount: fishInDb.length,
    missingFromDb: missingFish,
    miscategorizedBeforeAuditNote:
      'Raw catches are materials per THGL; Fish subcategory adds discoverability without changing category.',
    byCategoryInDb: fishInDb.reduce((acc, row) => {
      acc[row.category] = (acc[row.category] || 0) + 1
      return acc
    }, {}),
    sampleNames: fishInDb.slice(0, 25).map((row) => row.name),
  },
}

const outPath = fileURLToPath(new URL('../data/taxonomy/catalog-enumeration.json', import.meta.url))
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
console.log(JSON.stringify(report, null, 2))