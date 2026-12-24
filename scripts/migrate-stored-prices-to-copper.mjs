/**
 * One-time migration: all stored prices → integer copper in public/data/crimson-desert-items.sqlite.
 * Does not alter non-price text (requirements, names, camp fund quantities, cooldowns, etc.).
 */
import { writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  catalogSilverTextToCopper,
  soldBySectionTokenToCopper,
} from '../src/molecules/catalog/priceCopper.ts'

const sectionsOnly = process.argv.includes('--sections-only')

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const db = new DatabaseSync(dbPath)

const COPPER_PER_SILVER = 100

const report = {
  generatedAt: new Date().toISOString(),
  sources: [],
  unconverted: [],
  totals: {},
}

function isBarePriceString(text) {
  if (typeof text !== 'string') return false
  const trimmed = text.trim()
  if (!/^[\d,]+(?:\.\d+)?$/.test(trimmed)) return false
  return true
}

function parseCommaInteger(text) {
  const n = Number(String(text).replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}

function isCampFundsQuantity(token, prev) {
  const t = String(token).trim()
  const p = String(prev ?? '').trim()
  if (/^x[\d,]+$/i.test(t)) return true
  if (/^Camp Funds$/i.test(p) && /^x[\d,]+$/i.test(t)) return true
  if (/^Camp Food$/i.test(p) && /^x[\d,]+$/i.test(t)) return true
  return false
}

function isCooldownToken(token) {
  const t = String(token).trim()
  if (/^[\d,]+s$/i.test(t)) return true
  if (/^\d[\d,]*,\d[\d,]*,\d[\d,]*s$/i.test(t)) return true
  return false
}

function isQuantityToken(token, prev) {
  const t = String(token).trim()
  const p = String(prev ?? '').trim()
  if (/^x[\d,]+$/i.test(t)) return true
  if (/^Qty$/i.test(p) || /^×$/i.test(p)) return true
  if (/^\d+×$/i.test(t) || /^×\d+$/i.test(t)) return true
  return false
}

const MOUNT_PET_STAT_LABELS =
  /^(?:Health|Stamina|Attack|Movement Speed|Acceleration|Handling|Jump Power|Combat|Mobility|Stats|Battle|Wild|Animal|Elite)$/

function isMountOrPetCatalogStat(tokens, index) {
  const hasMobility = tokens.some((t) => String(t).trim() === 'Mobility')
  const hasHealth = tokens.some((t) => String(t).trim() === 'Health')
  if (!hasMobility || !hasHealth) return false
  const prev = String(tokens[index - 1] ?? '').trim()
  const label = String(tokens[index] ?? '').trim()
  if (MOUNT_PET_STAT_LABELS.test(prev)) return true
  if (MOUNT_PET_STAT_LABELS.test(label) && index + 1 < tokens.length) return true
  return false
}

function isNonPriceNumeric(token, tokens, index, title) {
  const t = String(token).trim()
  const prev = tokens[index - 1]
  const next = tokens[index + 1]
  if (isMountOrPetCatalogStat(tokens, index)) return true
  if (isCampFundsQuantity(t, prev)) return true
  if (isCooldownToken(t)) return true
  if (isQuantityToken(t, prev)) return true
  if (/%$/.test(t)) return true
  if (/^Lv\.?\s*\d+/i.test(t) || /^Lv\s*\d+/i.test(t)) return true
  if (/^Stock$/i.test(prev) && /^\d+$/.test(t)) return true
  if (/^Show all \d+/i.test(t)) return true
  if (/^Required to Learn$/i.test(prev) || /^Required Blueprint$/i.test(prev)) return true
  if (title === 'Skill') return true
  if (/^Dispatch/i.test(title) && !isBarePriceString(t)) return false
  if (/^Dispatch/i.test(title) && isBarePriceString(t)) {
    return isCampFundsQuantity(t, prev) || /^x/i.test(t)
  }
  if (/Crafting/i.test(title) && /^\d+$/.test(t) && /^(Qty|x\d+|\d+×)/i.test(String(next ?? ''))) return true
  return false
}

function priceLabelBefore(tokens, index) {
  const prev = String(tokens[index - 1] ?? '').trim()
  if (/^(Buy|Sell|Price)$/i.test(prev)) return 'item_stats_silver'
  if (/Trust\s+\d+\s+with/i.test(prev)) return false
  return null
}

/** Recoverable bare tokens: integer silver scale (5 → 500 copper); decimals → silver text; large ints already copper. */
function recoverableBareTokenToCopper(token, sellCopper) {
  if (typeof token === 'number' && Number.isFinite(token)) {
    const n = Math.round(token)
    if (n >= 100) return n
    if (sellCopper != null && n * COPPER_PER_SILVER === sellCopper) return sellCopper
    return n * COPPER_PER_SILVER
  }
  const text = String(token).trim()
  if (!isBarePriceString(text)) return null
  if (text.includes('.')) return catalogSilverTextToCopper(text)
  const intVal = parseCommaInteger(text)
  if (intVal == null) return null
  if (intVal >= 100) return Math.round(intVal)
  if (sellCopper != null && Math.round(intVal) * COPPER_PER_SILVER === sellCopper) return sellCopper
  return Math.round(intVal) * COPPER_PER_SILVER
}

function refinementPriceValuesForItem(itemId) {
  const rows = db.prepare('SELECT price FROM refinement_levels WHERE item_id = ? AND price IS NOT NULL').all(
    itemId,
  )
  return new Set(rows.map((row) => Math.round(row.price)))
}

function isHowToObtainVendorPriceToken(tokens, index) {
  const vendorStart = tokens.findIndex((t, i) => {
    if (String(t).trim() !== 'Store') return false
    const slice = tokens.slice(i, i + 4).map((x) => String(x).trim())
    return slice.join('|') === 'Store|Location|Stock|Price'
  })
  if (vendorStart < 0) return false
  const prev = String(tokens[index - 1] ?? '').trim()
  const next = String(tokens[index + 1] ?? '').trim()
  if (index < vendorStart + 4) return false
  if (!/^\d+$/.test(String(tokens[index] ?? '').trim())) return false
  if (!/^\d+$/.test(prev)) return false
  return index === tokens.length - 1 || next === 'Store' || /^[A-Z]/.test(next)
}

function howToObtainBareToCopper(token, buyCopper) {
  if (!isBarePriceString(token)) return null
  const intVal = parseCommaInteger(token)
  if (intVal == null) return null
  const asSilverCopper = Math.round(intVal) * COPPER_PER_SILVER
  if (buyCopper != null && asSilverCopper === buyCopper) return asSilverCopper
  if (intVal >= 100) return Math.round(intVal)
  return asSilverCopper
}

function convertLineToken(token, ctx) {
  if (typeof token === 'number' && Number.isFinite(token)) {
    if (ctx.title === 'Recoverable Items') {
      const copper = recoverableBareTokenToCopper(token, ctx.sellCopper)
      if (copper != null) return { value: copper, kind: 'recoverable_numeric' }
    }
    if (
      ctx.title === 'Sold By' ||
      ctx.title === 'Vendors' ||
      ctx.title === 'Rebuy from Merchant'
    ) {
      const copper = soldBySectionTokenToCopper(String(Math.round(token)), ctx.sellCopper)
      if (copper == null) return { error: 'sold_by_numeric' }
      return { value: copper, kind: 'sold_by_numeric' }
    }
    if (ctx.title === 'How to Obtain') return null
    return { value: Math.round(token), kind: 'already_numeric' }
  }
  if (!isBarePriceString(token)) return null
  if (isNonPriceNumeric(token, ctx.tokens, ctx.index, ctx.title)) return null
  if (/^Stats$/i.test(ctx.title) || /^Skill$/i.test(ctx.title) || /^Blueprint/i.test(ctx.title)) return null

  const labelKind = priceLabelBefore(ctx.tokens, ctx.index)
  if (labelKind === 'item_stats_silver') {
    const copper = catalogSilverTextToCopper(token)
    if (copper == null) return { error: 'item_stats_silver_parse_failed' }
    return { value: copper, kind: 'item_stats_silver_text' }
  }

  if (ctx.title === 'How to Obtain' && String(token).includes('.')) {
    const copper = catalogSilverTextToCopper(token)
    if (copper == null) return { error: 'obtain_decimal' }
    return { value: copper, kind: 'obtain_decimal_silver' }
  }

  if (ctx.title === 'How to Obtain' && isBarePriceString(token)) {
    if (isNonPriceNumeric(token, ctx.tokens, ctx.index, ctx.title)) return null
    if (isHowToObtainVendorPriceToken(ctx.tokens, ctx.index)) {
      const copper = howToObtainBareToCopper(token, ctx.buyCopper)
      if (copper != null) return { value: copper, kind: 'obtain_vendor_silver_int' }
    }
  }

  if (ctx.title === 'Refinement') {
    const stripped = parseCommaInteger(token)
    if (stripped == null) return { error: 'refinement_parse' }
    const rounded = Math.round(stripped)
    const known = ctx.refinementPrices ?? new Set()
    if (String(token).includes('.')) {
      return { value: Math.round(stripped * COPPER_PER_SILVER), kind: 'refinement_decimal_as_silver' }
    }
    if (known.has(rounded) || String(token).includes(',')) {
      return { value: rounded, kind: 'refinement_copper' }
    }
    return null
  }

  if (ctx.title === 'Recoverable Items') {
    const copper = recoverableBareTokenToCopper(token, ctx.sellCopper)
    if (copper == null) return { error: 'recoverable_token' }
    return { value: copper, kind: 'recoverable_bare_token' }
  }

  if (ctx.title === 'Sold By' || ctx.title === 'Vendors' || ctx.title === 'Rebuy from Merchant') {
    const copper = soldBySectionTokenToCopper(token, ctx.sellCopper)
    if (copper == null) return { error: 'sold_by_token' }
    return { value: copper, kind: 'sold_by_bare_token' }
  }

  if (ctx.title === 'Item Stats' && String(token).includes('.')) {
    const copper = catalogSilverTextToCopper(token)
    if (copper != null) return { value: copper, kind: 'item_stats_inline_silver' }
  }

  return null
}

function migrateTokens(itemId, title, tokens, sellCopper, buyCopper, refinementPrices) {
  if (!Array.isArray(tokens)) return tokens
  const counts = { converted: 0 }
  const out = tokens.map((entry, index) => {
    const ctx = { tokens, index, title, sellCopper, buyCopper, itemId, refinementPrices }
    const converted = convertLineToken(entry, ctx)
    if (converted?.value != null) {
      counts.converted++
      return converted.value
    }
    if (converted?.error) {
      report.unconverted.push({
        where: 'lines_json',
        itemId,
        title,
        token: entry,
        reason: converted.error,
      })
    }
    return entry
  })
  return { tokens: out, counts }
}

function priceColumnIndex(headers) {
  return headers.findIndex((h) => /^Price$/i.test(h.trim()) || /^Silver Price$/i.test(h.trim()))
}

function migrateTables(itemId, title, tables, refinementPrices) {
  let converted = 0
  if (!Array.isArray(tables)) return { tables, converted }
  const out = tables.map((table) => {
    if (!table || typeof table !== 'object') return table
    const headers = Array.isArray(table.headers) ? table.headers.map(String) : []
    const priceIdx = priceColumnIndex(headers)
    const rows = Array.isArray(table.rows)
      ? table.rows.map((row) => {
          if (!row || typeof row !== 'object' || !Array.isArray(row.cells)) return row
          const cells = [...row.cells]
          if (priceIdx >= 0 && priceIdx < cells.length) {
            const cell = cells[priceIdx]
            if (typeof cell === 'number') {
              if (title === 'How to Obtain') {
                const n = Math.round(cell)
                const copper = n >= 100 ? n : Math.round(n * COPPER_PER_SILVER)
                if (copper !== n) {
                  cells[priceIdx] = copper
                  converted++
                }
              }
              return { ...row, cells }
            }
            const text = String(cell ?? '').trim()
            if (text === '' || text === '—' || text === '-') return row
            if (!isBarePriceString(text)) return row
            let copper = null
            if (title === 'Refinement' && refinementPrices) {
              const levelCell = String(cells[0] ?? '').trim()
              const levelMatch = levelCell.match(/^\+(\d+)$/)
              const level = levelMatch ? Number(levelMatch[1]) : null
              if (level != null && refinementPrices.has(level)) {
                const expected = refinementPrices.get(level)
                const stripped = parseCommaInteger(text)
                if (stripped != null && Math.round(stripped) === expected) {
                  copper = expected
                }
              }
            }
            if (copper == null) {
              const stripped = parseCommaInteger(text)
              if (stripped != null && !String(text).includes('.')) {
                if (title === 'How to Obtain' && stripped < 100) {
                  copper = Math.round(stripped * COPPER_PER_SILVER)
                } else {
                  copper = Math.round(stripped)
                }
              } else {
                copper = catalogSilverTextToCopper(text)
              }
            }
            if (copper == null && typeof cell === 'number' && title === 'How to Obtain' && priceIdx >= 0) {
              const n = Math.round(cell)
              copper = n >= 100 ? n : Math.round(n * COPPER_PER_SILVER)
            }
            if (copper != null) {
              cells[priceIdx] = copper
              converted++
            } else {
              report.unconverted.push({
                where: 'tables_json',
                itemId,
                title,
                token: text,
                reason: 'table_price_cell',
              })
            }
          }
          return { ...row, cells }
        })
      : []
    return { ...table, headers, rows }
  })
  return { tables: out, converted }
}

function refinementPriceMap(itemId) {
  const rows = db.prepare('SELECT level, price FROM refinement_levels WHERE item_id = ?').all(itemId)
  const map = new Map()
  for (const row of rows) {
    if (row.price != null) map.set(row.level, Math.round(row.price))
  }
  return map
}

// refinementPriceMap used for table row validation; refinementPriceValuesForItem for line tokens

function silverTextToCopper(text) {
  return catalogSilverTextToCopper(text)
}

db.exec('PRAGMA foreign_keys = OFF')
db.exec('BEGIN')

let itemsBefore = db.prepare('SELECT COUNT(*) AS n FROM items').get().n
const sampleBuySell = sectionsOnly
  ? null
  : db.prepare("SELECT id, buy_price, sell_price FROM items WHERE id = 'crossroads-necklace'").get()

if (!sectionsOnly) db.exec(`CREATE TABLE items_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL REFERENCES categories(key),
  subcategory TEXT,
  rarity TEXT,
  tier TEXT,
  summary TEXT,
  icon TEXT,
  is_dlc INTEGER NOT NULL DEFAULT 0,
  is_quest_reward INTEGER NOT NULL DEFAULT 0,
  abyss_sockets INTEGER,
  description TEXT,
  cannot_sell INTEGER NOT NULL DEFAULT 0,
  destroyed_on_break INTEGER NOT NULL DEFAULT 0,
  has_dlc_chip INTEGER NOT NULL DEFAULT 0,
  is_new_in_dlc INTEGER NOT NULL DEFAULT 0,
  buy_price INTEGER,
  sell_price INTEGER,
  source_label TEXT,
  variant_of TEXT
)`)

let itemsBuyConverted = 0
let itemsSellConverted = 0
if (!sectionsOnly) {
  const itemRows = db.prepare('SELECT * FROM items').all()
  for (const row of itemRows) {
    db.prepare(
      `INSERT INTO items_new (
        id, name, category, subcategory, rarity, tier, summary, icon,
        is_dlc, is_quest_reward, abyss_sockets, description, cannot_sell,
        destroyed_on_break, has_dlc_chip, is_new_in_dlc,
        buy_price, sell_price, source_label, variant_of
      ) VALUES (
        @id, @name, @category, @subcategory, @rarity, @tier, @summary, @icon,
        @is_dlc, @is_quest_reward, @abyss_sockets, @description, @cannot_sell,
        @destroyed_on_break, @has_dlc_chip, @is_new_in_dlc,
        @buy_price, @sell_price, @source_label, @variant_of
      )`,
    ).run({
      ...row,
      buy_price: silverTextToCopper(row.buy_price),
      sell_price: silverTextToCopper(row.sell_price),
    })
    if (row.buy_price) itemsBuyConverted++
    if (row.sell_price) itemsSellConverted++
  }

  db.exec('DROP TABLE items')
  db.exec('ALTER TABLE items_new RENAME TO items')
  db.exec('CREATE INDEX IF NOT EXISTS idx_items_category ON items(category, subcategory)')
  db.exec('CREATE INDEX IF NOT EXISTS idx_items_name ON items(name)')
  db.exec('CREATE INDEX IF NOT EXISTS idx_items_rarity ON items(rarity)')
  db.exec('CREATE INDEX IF NOT EXISTS idx_items_tier ON items(tier)')
  db.exec('CREATE INDEX IF NOT EXISTS idx_items_subcategory ON items(subcategory)')

  report.sources.push({
    table: 'items.buy_price',
    beforeUnit: 'silver text (comma decimals); evidence crossroads-necklace 3,200.00 → scraped vendor 320000 copper',
    afterUnit: 'integer copper',
    rowsConverted: { buy: itemsBuyConverted, sell: itemsSellConverted },
    sampleBefore: sampleBuySell,
    sampleAfter: db
      .prepare("SELECT id, buy_price, sell_price FROM items WHERE id = 'crossroads-necklace'")
      .get(),
  })

  const refFractional = db
    .prepare('SELECT COUNT(*) AS n FROM refinement_levels WHERE price IS NOT NULL AND price != ROUND(price)')
    .get().n
  db.exec('UPDATE refinement_levels SET price = ROUND(price) WHERE price IS NOT NULL')
  report.sources.push({
    table: 'refinement_levels.price',
    beforeUnit: 'REAL copper (evidence ancient-shield level 0 price 1510 matches metric base 1510)',
    afterUnit: 'integer copper (ROUND)',
    fractionalRowsRounded: refFractional,
    sampleAfter: db
      .prepare("SELECT level, price FROM refinement_levels WHERE item_id='ancient-shield' ORDER BY level LIMIT 3")
      .all(),
  })

  const scrapedUpdated = db.prepare(
    `UPDATE scraped_prices SET
      amount = ROUND(amount),
      amount_text = CAST(ROUND(amount) AS TEXT),
      currency = 'copper'`,
  ).run()
  report.sources.push({
    table: 'scraped_prices.amount',
    beforeUnit: 'REAL copper, amount_text mixed',
    afterUnit: 'integer copper REAL + amount_text digits only',
    rows: scrapedUpdated.changes,
    sampleAfter: db.prepare('SELECT amount, amount_text, currency FROM scraped_prices LIMIT 3').all(),
  })

  db.exec(
    `UPDATE item_metrics SET base_value = ROUND(base_value), max_value = ROUND(max_value) WHERE metric_key = 'price'`,
  )
} else {
  report.sources.push({
    table: 'sections-only-pass',
    note: 'Skipped items/scraped/refinement rebuild; re-migrated section JSON only',
  })
}

// JSON sections
const sectionTables = ['item_sections', 'item_vendors_full', 'item_quest_rewards_full']
let linesConverted = 0
let tablesConverted = 0

function sectionContext(tableName, row) {
  if (tableName === 'item_sections') return row.title ?? ''
  if (tableName === 'item_vendors_full') {
    return row.collection === 'catalog_2' ? 'Vendors' : ''
  }
  if (tableName === 'item_quest_rewards_full') return 'Quest Reward'
  return ''
}

for (const tableName of sectionTables) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all()
  if (!cols.some((c) => c.name === 'lines_json')) continue
  const hasTitle = cols.some((c) => c.name === 'title')
  const hasPosition = cols.some((c) => c.name === 'position')
  const positionCol = hasPosition ? ', position' : ''
  const selectSql = hasTitle
    ? `SELECT rowid AS sqlite_rowid, record_id, item_id, title, collection, lines_json, tables_json${positionCol} FROM ${tableName}`
    : `SELECT rowid AS sqlite_rowid, record_id, item_id, collection, lines_json, tables_json${positionCol} FROM ${tableName}`
  const rows = db.prepare(selectSql).all()
  for (const row of rows) {
    const priceRow = db.prepare('SELECT buy_price, sell_price FROM items WHERE id = ?').get(row.item_id)
    const sellCopper = priceRow?.sell_price ?? null
    const buyCopper = priceRow?.buy_price ?? null
    let tokens = []
    let tables = []
    try {
      tokens = row.lines_json ? JSON.parse(row.lines_json) : []
    } catch {
      tokens = []
    }
    try {
      tables = row.tables_json ? JSON.parse(row.tables_json) : []
    } catch {
      tables = []
    }
    if (!Array.isArray(tokens)) tokens = []
    const title = sectionContext(tableName, row)
    const refPrices =
      title === 'Refinement' ? refinementPriceValuesForItem(row.item_id) : null
    const lineResult = migrateTokens(row.item_id, title, tokens, sellCopper, buyCopper, refPrices)
    linesConverted += lineResult.counts.converted
    const refMap = title === 'Refinement' ? refinementPriceMap(row.item_id) : null
    const tableResult = migrateTables(row.item_id, title, tables, refMap)
    tablesConverted += tableResult.converted
    const rowKey = Number(row.sqlite_rowid)
    if (tableName === 'item_sections' && row.position != null) {
      db.prepare(
        `UPDATE ${tableName} SET lines_json = ?, tables_json = ? WHERE record_id = ? AND position = ?`,
      ).run(
        JSON.stringify(lineResult.tokens),
        JSON.stringify(tableResult.tables),
        row.record_id,
        row.position,
      )
    } else {
      db.prepare(`UPDATE ${tableName} SET lines_json = ?, tables_json = ? WHERE rowid = ?`).run(
        JSON.stringify(lineResult.tokens),
        JSON.stringify(tableResult.tables),
        rowKey,
      )
    }
  }
}

report.sources.push({
  table: 'item_sections/item_vendors_full/item_quest_rewards_full lines_json',
  beforeUnit: 'bare price strings (silver decimals, comma copper/silver display, copper integers)',
  afterUnit: 'JSON numbers integer copper for price tokens only',
  valuesConverted: linesConverted,
})
report.sources.push({
  table: 'item_sections tables_json Price column cells',
  beforeUnit: 'comma-formatted price strings (Refinement Price matches refinement_levels copper)',
  afterUnit: 'JSON numbers integer copper',
  valuesConverted: tablesConverted,
})

db.prepare(`INSERT INTO meta(key, value) VALUES('price_copper_migration', ?) 
  ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(report.generatedAt)

db.exec('COMMIT')
db.exec('PRAGMA foreign_keys = ON')

report.totals = {
  items: itemsBefore,
  linesConverted,
  tablesConverted,
  unconvertedCount: report.unconverted.length,
}

const sampleHoney = db.prepare("SELECT sell_price FROM items WHERE id='honey-10033'").get()
const sampleAncient = db.prepare("SELECT buy_price, sell_price FROM items WHERE id='ancient-shield'").get()
report.samplesAfter = { honey: sampleHoney, ancientShield: sampleAncient }

writeFileSync(
  new URL('../data/scraped/price-copper-migration-report.json', import.meta.url).pathname,
  JSON.stringify(report, null, 2),
)
console.log(JSON.stringify(report.totals, null, 2))
console.log('unconverted sample', report.unconverted.slice(0, 20))
db.close()