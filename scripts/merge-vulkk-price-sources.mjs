/**
 * Merge VULKK shop vendor prices and item sell prices into scraped_prices (gap-fill only).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  buildCraftProfitRows,
  summarizeCraftProfits,
} from '../src/molecules/catalog/craftingCost.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'
import {
  VULKK_ITEM_BASE,
  VULKK_STORE_BASE,
  gamingToolsSlugToVulkkItemPath,
  vulkkPriceTextToCopper,
} from './vulkk-price.mjs'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const SHOPS = new URL('../data/scraped/vulkk-shop-prices.jsonl', import.meta.url).pathname
const ITEM_SELLS = new URL('../data/scraped/vulkk-item-sells.jsonl', import.meta.url).pathname
const GAMING = new URL('../data/scraped/gaming-tools-sell-prices.json', import.meta.url).pathname
const GAMING_FILL = new URL('../data/scraped/gaming-tools-fillable-missing-sell.json', import.meta.url)
  .pathname
const THGL_STOCK = new URL('../data/scraped/thgl-vendor-stock.jsonl', import.meta.url).pathname
const SLUG_NAMES = new URL('../data/scraped/vulkk-slug-vendor-names.json', import.meta.url).pathname
const REPORT = new URL('../data/scraped/vulkk-price-merge-report.json', import.meta.url).pathname

/** VULKK page title ≠ in-game vendor label for some slugs. */
const VENDOR_NAME_BY_SLUG = new Map(
  Object.entries({
    'house-lanford-equipment-shop': 'House Lanford Equipment Shop',
    'argent-peaks-equipment-shop': 'House Lanford Equipment Shop',
    'camp-quartermaster': 'Camp Outfitter',
    ...(existsSync(SLUG_NAMES) ? JSON.parse(readFileSync(SLUG_NAMES, 'utf8')) : {}),
  }),
)

function loadIdByName(db) {
  return new Map(
    db.prepare('SELECT id, name FROM items').all().map((r) => [r.name.trim().toLowerCase(), r.id]),
  )
}

function vendorNameForShop(shopSlug, shopNameFromPage, thglBySlug) {
  if (VENDOR_NAME_BY_SLUG.has(shopSlug)) return VENDOR_NAME_BY_SLUG.get(shopSlug)
  if (thglBySlug.has(shopSlug)) return thglBySlug.get(shopSlug)
  return shopNameFromPage
}

function loadThglVendorBySlug() {
  /** @type {Map<string, string>} */
  const bySlug = new Map()
  if (!existsSync(THGL_STOCK)) return bySlug
  for (const line of readFileSync(THGL_STOCK, 'utf8').trim().split('\n').filter(Boolean)) {
    const { vendorName, vendorHref } = JSON.parse(line)
    const slug = vendorHref?.split('vendor_store_')[1]?.replace(/^\//, '')
    if (!slug) continue
    const guesses = [
      slug.replace(/_/g, '-'),
      slug.replace(/^whitemt/, 'house-lanford'),
    ]
    for (const g of guesses) bySlug.set(g, vendorName)
  }
  return bySlug
}

function gamingToolsSellById(idByName) {
  /** @type {Map<string, { copper: number, url: string }>} */
  const byId = new Map()
  const add = (name, slug, sell, coin) => {
    if (sell == null || coin == null) return
    const n = Number(String(sell).replace(/,/g, ''))
    if (!Number.isFinite(n)) return
    const copper = coin === 'Silver' ? Math.round(n * 100) : Math.round(n)
    const itemId = idByName.get(String(name).trim().toLowerCase())
    if (!itemId) return
    const path = gamingToolsSlugToVulkkItemPath(slug)
    byId.set(itemId, { copper, url: `${VULKK_ITEM_BASE}${path}/` })
  }
  for (const row of JSON.parse(readFileSync(GAMING, 'utf8'))) {
    add(row.name, row.slug, row.sell, row.coin)
  }
  for (const [name, meta] of JSON.parse(readFileSync(GAMING_FILL, 'utf8'))) {
    if (meta?.cannot === '1' || !meta?.id) continue
    const itemId = meta.id
    if (idByName.has(name.trim().toLowerCase()) === false) {
      idByName.set(name.trim().toLowerCase(), itemId)
    }
    const n = Number(String(meta.sell).replace(/,/g, ''))
    if (!Number.isFinite(n) || meta.coin == null) continue
    const copper = meta.coin === 'Silver' ? Math.round(n * 100) : Math.round(n)
    const path = gamingToolsSlugToVulkkItemPath(meta.slug)
    byId.set(itemId, { copper, url: `${VULKK_ITEM_BASE}${path}/` })
  }
  return byId
}

const db = new DatabaseSync(dbPath)
const idByName = loadIdByName(db)
const thglBySlug = loadThglVendorBySlug()
const gamingSellById = gamingToolsSellById(idByName)

const catalogBefore = new SqliteItemCatalog(openNodeSqlite(dbPath))
const craftingBefore = summarizeCraftProfits(
  buildCraftProfitRows(catalogBefore.listCraftingCatalog()),
)

const insert = db.prepare(`
  INSERT INTO scraped_prices (item_id, kind, amount_text, amount, currency, vendor_name)
  VALUES (?, ?, ?, ?, 'copper', ?)
`)

const report = {
  craftingBefore,
  addedVendor: [],
  addedSell: [],
  skippedConflictingVendor: [],
  skippedConflictingSell: [],
  disagreementsUnresolved: [],
  skippedCannotSell: [],
}

db.exec('BEGIN')

/** @type {Map<string, { copper: number, shopUrl: string, priceText: string | null }>} */
const vulkkVendorOffers = new Map()

if (existsSync(SHOPS)) {
  for (const line of readFileSync(SHOPS, 'utf8').trim().split('\n').filter(Boolean)) {
    const shop = JSON.parse(line)
    const vendorName = vendorNameForShop(shop.shopSlug, shop.shopName, thglBySlug)
    const shopUrl = shop.shopUrl ?? `${VULKK_STORE_BASE}${shop.shopSlug}/`
    for (const item of shop.items ?? []) {
      if (item.copper == null || item.copper <= 0) continue
      const itemId = idByName.get(item.name.trim().toLowerCase())
      if (!itemId) continue
      const key = `${itemId}\0${vendorName}`
      vulkkVendorOffers.set(key, {
        copper: item.copper,
        shopUrl,
        priceText: item.priceText ?? null,
      })
    }
  }
}

const items = db.prepare('SELECT id, name, cannot_sell FROM items').all()

for (const [key, offer] of vulkkVendorOffers) {
  const [itemId, vendorName] = key.split('\0')
  const item = items.find((i) => i.id === itemId)
  if (!item) continue
  const rows = db
    .prepare(
      `SELECT id, kind, amount, vendor_name FROM scraped_prices WHERE item_id = ? ORDER BY id`,
    )
    .all(itemId)
  const existing = rows.find(
    (r) => r.kind === 'vendor' && String(r.vendor_name).trim() === vendorName,
  )
  if (existing) {
    const stored = Math.round(existing.amount)
    if (stored !== offer.copper) {
      report.disagreementsUnresolved.push({
        itemId,
        name: item.name,
        vendorName,
        storedCopper: stored,
        vulkkCopper: offer.copper,
        vulkkPriceText: offer.priceText,
        shopUrl: offer.shopUrl,
      })
    }
    continue
  }
  insert.run(itemId, 'vendor', String(offer.copper), offer.copper, vendorName)
  report.addedVendor.push({
    itemId,
    name: item.name,
    vendorName,
    copper: offer.copper,
    shopUrl: offer.shopUrl,
  })
}

function addSellFromVulkk(itemId, name, copper, url, cannotSell) {
  if (cannotSell) {
    report.skippedCannotSell.push({ itemId, name, copper, url })
    return
  }
  const rows = db
    .prepare(`SELECT id, kind, amount, vendor_name FROM scraped_prices WHERE item_id = ?`)
    .all(itemId)
  const sellRows = rows.filter((r) => r.kind === 'sell')
  if (sellRows.length > 0) {
    const match = sellRows.some((s) => Math.round(s.amount) === copper)
    if (!match) {
      report.skippedConflictingSell.push({
        itemId,
        name,
        stored: sellRows.map((s) => ({ copper: s.amount, source: s.vendor_name })),
        vulkkCopper: copper,
        url,
      })
    }
    return
  }
  insert.run(itemId, 'sell', String(copper), copper, url)
  report.addedSell.push({ itemId, name, copper, url })
}

if (existsSync(ITEM_SELLS)) {
  for (const line of readFileSync(ITEM_SELLS, 'utf8').trim().split('\n').filter(Boolean)) {
    const row = JSON.parse(line)
    if (row.sellCopper == null) continue
    const itemId =
      idByName.get(row.name.trim().toLowerCase()) ??
      idByName.get(row.slug.replace(/-/g, ' ').trim().toLowerCase())
    const item = items.find((i) => i.id === itemId)
    if (!item || !itemId) continue
    addSellFromVulkk(itemId, item.name, row.sellCopper, row.itemUrl, Boolean(item.cannot_sell))
  }
}

for (const item of items) {
  const meta = gamingSellById.get(item.id)
  if (!meta) continue
  const rows = db
    .prepare(`SELECT kind FROM scraped_prices WHERE item_id = ? AND kind = 'sell'`)
    .all(item.id)
  if (rows.length > 0) continue
  addSellFromVulkk(item.id, item.name, meta.copper, meta.url, Boolean(item.cannot_sell))
}

db.exec('COMMIT')

const craftingAfter = summarizeCraftProfits(
  buildCraftProfitRows(new SqliteItemCatalog(openNodeSqlite(dbPath)).listCraftingCatalog()),
)

const payload = {
  craftingAfter,
  summary: {
    addedVendor: report.addedVendor.length,
    addedSell: report.addedSell.length,
    disagreementsUnresolved: report.disagreementsUnresolved.length,
    skippedConflictingSell: report.skippedConflictingSell.length,
    skippedCannotSell: report.skippedCannotSell.length,
  },
  ...report,
}
writeFileSync(REPORT, JSON.stringify(payload, null, 2))
console.log(JSON.stringify({ summary: payload.summary, craftingBefore, craftingAfter }, null, 2))
db.close()