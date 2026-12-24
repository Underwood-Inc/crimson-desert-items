/**
 * Add gaming.tools labeled sell prices and QuestLog vendor (buy) hints without
 * overwriting conflicting stored prices. Reclassifies th.gl PRICE rows that match vendor buy.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  buildCraftProfitRows,
  summarizeCraftProfits,
} from '../src/molecules/catalog/craftingCost.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const GAMING_TOOLS = new URL('../data/scraped/gaming-tools-sell-prices.json', import.meta.url).pathname
const GAMING_FILLABLE = new URL(
  '../data/scraped/gaming-tools-fillable-missing-sell.json',
  import.meta.url,
).pathname
const QUESTLOG = new URL('../data/scraped/questlog-prices.json', import.meta.url).pathname
const QUESTLOG_FILLABLE = new URL('../data/scraped/questlog-fillable-vendor.json', import.meta.url)
  .pathname
const REPORT = new URL('../data/scraped/external-price-merge-report.json', import.meta.url).pathname

const GAMING_TOOLS_BASE = 'https://crimsondesert.gaming.tools/items/'
const QUESTLOG_SOURCE = 'questlog.casual-heroes.com Price'

function parseCopperFromQuestlogToken(text) {
  const digits = String(text).replace(/,/g, '')
  const n = Number(digits)
  return Number.isFinite(n) ? Math.round(n) : null
}

function gamingToolsCopper(entry) {
  if (entry.sell == null || entry.coin == null) return null
  const n = Number(String(entry.sell).replace(/,/g, ''))
  if (!Number.isFinite(n)) return null
  return entry.coin === 'Silver' ? Math.round(n * 100) : Math.round(n)
}

function loadIdByName(db) {
  return new Map(
    db.prepare('SELECT id, name FROM items').all().map((r) => [r.name.trim().toLowerCase(), r.id]),
  )
}

function loadGamingToolsById(idByName) {
  /** @type {Map<string, { copper: number, slug: string }>} */
  const byId = new Map()
  for (const row of JSON.parse(readFileSync(GAMING_TOOLS, 'utf8'))) {
    if (row.sell == null) continue
    const copper = gamingToolsCopper(row)
    if (copper == null) continue
    const itemId = idByName.get((row.name ?? '').trim().toLowerCase())
    if (!itemId) continue
    byId.set(itemId, { copper, slug: row.slug })
  }
  for (const [, meta] of JSON.parse(readFileSync(GAMING_FILLABLE, 'utf8'))) {
    if (!meta?.id || meta.cannot === '1') continue
    const copper = meta.copper ?? gamingToolsCopper(meta)
    if (copper == null) continue
    byId.set(meta.id, { copper, slug: meta.slug })
  }
  return byId
}

function loadQuestlogById(idByName) {
  /** @type {Map<string, number>} */
  const byId = new Map()
  for (const row of JSON.parse(readFileSync(QUESTLOG, 'utf8'))) {
    const prices = (row.prices ?? [])
      .map((p) => parseCopperFromQuestlogToken(p))
      .filter((p) => p != null && p > 0)
    if (prices.length === 0) continue
    const id = idByName.get((row.name ?? '').trim().toLowerCase())
    if (!id) continue
    byId.set(id, Math.min(...prices))
  }
  for (const row of JSON.parse(readFileSync(QUESTLOG_FILLABLE, 'utf8'))) {
    if (!row.id || row.cannot === '1') continue
    if (row.price != null) byId.set(row.id, row.price)
  }
  return byId
}

function minVendorCopper(rows) {
  const vendors = rows.filter((r) => r.kind === 'vendor' && r.vendor_name)
  if (vendors.length === 0) return null
  return Math.min(...vendors.map((r) => Math.round(r.amount)))
}

function isGamingToolsSell(row) {
  return row.kind === 'sell' && String(row.vendor_name ?? '').startsWith(GAMING_TOOLS_BASE)
}

const db = new DatabaseSync(dbPath)
const idByName = loadIdByName(db)
const gamingById = loadGamingToolsById(idByName)
const questlogById = loadQuestlogById(idByName)

const catalogBefore = new SqliteItemCatalog(openNodeSqlite(dbPath))
const craftingBefore = summarizeCraftProfits(
  buildCraftProfitRows(catalogBefore.listCraftingCatalog()),
)
const scrapedBefore = db.prepare('SELECT COUNT(*) n FROM scraped_prices').get().n

const items = db.prepare('SELECT id, name, cannot_sell FROM items').all()
const itemById = new Map(items.map((i) => [i.id, { ...i, cannot_sell: Boolean(i.cannot_sell) }]))

const insert = db.prepare(`
  INSERT INTO scraped_prices (item_id, kind, amount_text, amount, currency, vendor_name)
  VALUES (?, ?, ?, ?, 'copper', ?)
`)
const delRow = db.prepare('DELETE FROM scraped_prices WHERE id = ?')

const report = {
  removedBuyLikeThglSell: [],
  removedWrongThglSell: [],
  unclearThglSell: [],
  addedGamingToolsSell: [],
  addedQuestlogVendor: [],
  skippedCannotSell: [],
  skippedConflictingSell: [],
  examples: [],
}

db.exec('BEGIN')

for (const item of items) {
  const cannotSell = Boolean(item.cannot_sell)
  let rows = db
    .prepare(
      `SELECT id, kind, amount, vendor_name FROM scraped_prices WHERE item_id = ? ORDER BY id`,
    )
    .all(item.id)

  const minV = minVendorCopper(rows)
  const gt = gamingById.get(item.id)

  for (const row of rows) {
    if (row.kind !== 'sell' || row.vendor_name !== 'th.gl PRICE') continue
    const sellCopper = Math.round(row.amount)
    if (gt != null && gt.copper !== sellCopper) {
      if (minV != null && sellCopper === minV) {
        delRow.run(row.id)
        report.removedBuyLikeThglSell.push({
          itemId: item.id,
          name: item.name,
          copper: sellCopper,
          gtSell: gt.copper,
          reason: 'th.gl PRICE matched vendor buy',
        })
      } else {
        delRow.run(row.id)
        report.removedWrongThglSell.push({
          itemId: item.id,
          name: item.name,
          wasCopper: sellCopper,
          gtSell: gt.copper,
          minVendor: minV,
          reason: 'th.gl PRICE differs from gaming.tools sell',
        })
      }
    } else if (gt == null && minV != null && sellCopper === minV) {
      delRow.run(row.id)
      report.removedBuyLikeThglSell.push({
        itemId: item.id,
        name: item.name,
        copper: sellCopper,
        reason: 'th.gl PRICE matched vendor buy (no gaming.tools sell)',
      })
    } else if (gt != null && gt.copper === sellCopper) {
      // keep correct th.gl sell when it matches gaming.tools
    }
  }

  rows = db
    .prepare(`SELECT id, kind, amount, vendor_name FROM scraped_prices WHERE item_id = ?`)
    .all(item.id)

  if (gt != null) {
    if (cannotSell) {
      report.skippedCannotSell.push({ itemId: item.id, name: item.name, gtCopper: gt.copper })
    } else {
      const sellRows = rows.filter((r) => r.kind === 'sell')
      const hasCorrectSell = sellRows.some((s) => Math.round(s.amount) === gt.copper)
      if (!hasCorrectSell) {
        if (sellRows.length === 0) {
          const url = `${GAMING_TOOLS_BASE}${gt.slug}`
          insert.run(item.id, 'sell', String(gt.copper), gt.copper, url)
          report.addedGamingToolsSell.push({
            itemId: item.id,
            name: item.name,
            copper: gt.copper,
            kind: 'sell',
            source: url,
          })
        } else {
          report.skippedConflictingSell.push({
            itemId: item.id,
            name: item.name,
            stored: sellRows.map((s) => ({ copper: s.amount, source: s.vendor_name })),
            gamingTools: gt.copper,
          })
        }
      }
    }
  }

  const qlPrice = questlogById.get(item.id)
  if (qlPrice != null) {
    rows = db
      .prepare(`SELECT id, kind, amount, vendor_name FROM scraped_prices WHERE item_id = ?`)
      .all(item.id)
    const namedVendor = rows.some((r) => r.kind === 'vendor' && r.vendor_name)
    const gtSell = gamingById.get(item.id)?.copper ?? null
    if (!namedVendor && qlPrice !== gtSell) {
      const exists = rows.some(
        (r) =>
          r.kind === 'vendor' &&
          Math.round(r.amount) === qlPrice &&
          r.vendor_name === QUESTLOG_SOURCE,
      )
      if (!exists) {
        insert.run(item.id, 'vendor', String(qlPrice), qlPrice, QUESTLOG_SOURCE)
        report.addedQuestlogVendor.push({
          itemId: item.id,
          name: item.name,
          copper: qlPrice,
          kind: 'vendor',
          source: QUESTLOG_SOURCE,
        })
      }
    }
  }
}

db.exec('COMMIT')

const craftingAfter = summarizeCraftProfits(
  buildCraftProfitRows(new SqliteItemCatalog(openNodeSqlite(dbPath)).listCraftingCatalog()),
)
const scrapedAfter = db.prepare('SELECT COUNT(*) n FROM scraped_prices').get().n

const exampleIds = [
  'peas',
  'stag-beetle',
  'mussel',
  'potato',
  'bread',
  'abalone',
  'bluewake-sail',
  'fancy-meal',
  'apollonias-elixir',
  'miscellaneous-cogwheel',
]
for (const id of exampleIds) {
  const meta = itemById.get(id)
  if (!meta) continue
  const prices = db
    .prepare(
      `SELECT kind, amount, vendor_name FROM scraped_prices WHERE item_id = ? ORDER BY kind, amount`,
    )
    .all(id)
  report.examples.push({ itemId: id, name: meta.name, rows: prices })
}

const payload = {
  scrapedRows: { before: scrapedBefore, after: scrapedAfter },
  craftingBefore,
  craftingAfter,
  summary: {
    removedBuyLikeThglSell: report.removedBuyLikeThglSell.length,
    removedWrongThglSell: report.removedWrongThglSell.length,
    unclearThglSell: report.unclearThglSell.length,
    addedGamingToolsSell: report.addedGamingToolsSell.length,
    addedQuestlogVendor: report.addedQuestlogVendor.length,
    skippedConflictingSell: report.skippedConflictingSell.length,
    skippedCannotSell: report.skippedCannotSell.length,
  },
  ...report,
}

writeFileSync(REPORT, JSON.stringify(payload, null, 2))
console.log(JSON.stringify({ summary: payload.summary, craftingBefore, craftingAfter, examples: report.examples }, null, 2))
db.close()