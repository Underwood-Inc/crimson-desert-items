import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { vulkkPriceTextToCopper } from './vulkk-price.mjs'

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const SHOP_BUY_PATH = new URL(
  '../data/scraped/vulkk-collected/vulkk-shop-buy-prices.jsonl',
  import.meta.url,
).pathname
const MAT_SELL_PATH = new URL(
  '../data/scraped/vulkk-collected/vulkk-material-item-prices.jsonl',
  import.meta.url,
).pathname
const CRAFT_SELL_PATH = new URL(
  '../data/scraped/vulkk-collected/vulkk-craftable-sell-prices.jsonl',
  import.meta.url,
).pathname
const SHOP_MD_DIR = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
const SLUG_NAMES_PATH = new URL('../data/scraped/vulkk-slug-vendor-names.json', import.meta.url)
  .pathname
const REPORT_PATH = new URL(
  '../data/scraped/vulkk-collected/vulkk-collected-merge-report.json',
  import.meta.url,
).pathname

function readJsonl(filePath) {
  return readFileSync(filePath, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function cleanDisplay(text) {
  return String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function normKey(text) {
  return cleanDisplay(text).toLowerCase()
}

function headingFromShopMarkdown(slug) {
  const mdPath = SHOP_MD_DIR + slug + '.md'
  if (!existsSync(mdPath)) return null
  for (const line of readFileSync(mdPath, 'utf8').split('\n')) {
    const match = line.match(/^#\s+(.+)$/)
    if (match && !match[1].startsWith('Content from ')) {
      return cleanDisplay(match[1])
    }
  }
  return null
}

const slugAliasMap = {
  'house-lanford-equipment-shop': 'House Lanford Equipment Shop',
  'argent-peaks-equipment-shop': 'House Lanford Equipment Shop',
  'camp-quartermaster': 'Camp Outfitter',
  ...(existsSync(SLUG_NAMES_PATH) ? JSON.parse(readFileSync(SLUG_NAMES_PATH, 'utf8')) : {}),
}

const db = new DatabaseSync(dbPath)

// Index items by exact case-insensitive name
const itemsByName = new Map()
for (const row of db.prepare('SELECT id, name, cannot_sell FROM items').all()) {
  const key = row.name.trim().toLowerCase()
  if (!itemsByName.has(key)) itemsByName.set(key, [])
  itemsByName.get(key).push(row)
}

function resolveUniqueItem(name) {
  const key = String(name ?? '').trim().toLowerCase()
  const matches = itemsByName.get(key)
  if (!matches || matches.length === 0) return { status: 'unmatched' }
  if (matches.length > 1) {
    return { status: 'ambiguous', ids: matches.map((m) => m.id) }
  }
  return { status: 'unique', item: matches[0] }
}

const existingVendorByItem = new Map()
const existingSellByItem = new Map()
for (const row of db
  .prepare('SELECT id, item_id, kind, amount, vendor_name FROM scraped_prices')
  .all()) {
  if (row.kind === 'vendor') {
    if (!existingVendorByItem.has(row.item_id)) existingVendorByItem.set(row.item_id, [])
    existingVendorByItem.get(row.item_id).push({
      vendorName: row.vendor_name,
      normVendor: normKey(row.vendor_name),
      copper: Math.round(row.amount),
    })
  } else if (row.kind === 'sell') {
    if (!existingSellByItem.has(row.item_id)) existingSellByItem.set(row.item_id, [])
    existingSellByItem.get(row.item_id).push({
      vendorName: row.vendor_name,
      copper: Math.round(row.amount),
    })
  }
}

const insertStmt = db.prepare(`
  INSERT INTO scraped_prices (item_id, kind, amount_text, amount, currency, vendor_name)
  VALUES (?, ?, ?, ?, 'copper', ?)
`)

const addedVendor = []
const addedSell = []
const skippedDisagreements = []
const skippedSellDisagreements = []
const skippedAmbiguousNames = []
const skippedNonCopperCurrencies = []
const nonCopperByCurrency = {}
const skippedCannotSell = []
const skippedUnmatchedNames = []
let alreadyMatchedVendor = 0
let alreadyHadSell = 0

db.exec('BEGIN')

// 1. Merge VULKK shop buy prices as kind='vendor'
const seenShopItemKeys = new Set()
for (const row of readJsonl(SHOP_BUY_PATH)) {
  const rawShopName = String(row.shopName ?? '').trim()
  const shopHeading =
    !rawShopName || rawShopName.startsWith('Content from ')
      ? headingFromShopMarkdown(row.shopSlug) || rawShopName
      : cleanDisplay(rawShopName)

  if (row.currency !== 'Silver') {
    nonCopperByCurrency[row.currency] = (nonCopperByCurrency[row.currency] || 0) + 1
    skippedNonCopperCurrencies.push({
      shopSlug: row.shopSlug,
      shopName: shopHeading,
      itemName: row.itemName,
      priceText: row.priceText,
      currency: row.currency,
    })
    continue
  }

  const copper = vulkkPriceTextToCopper(row.priceText)
  if (copper == null || copper <= 0) continue

  const resolved = resolveUniqueItem(row.itemName)
  if (resolved.status === 'ambiguous') {
    skippedAmbiguousNames.push({
      source: 'shop',
      shopSlug: row.shopSlug,
      shopName: shopHeading,
      itemName: row.itemName,
      copper,
      matchedIds: resolved.ids,
    })
    continue
  }
  if (resolved.status === 'unmatched') {
    skippedUnmatchedNames.push({
      source: 'shop',
      shopSlug: row.shopSlug,
      shopName: shopHeading,
      itemName: row.itemName,
      copper,
    })
    continue
  }

  const item = resolved.item
  const normHeading = normKey(shopHeading)
  const dedupeKey = item.id + '\0' + normHeading
  if (seenShopItemKeys.has(dedupeKey)) continue
  seenShopItemKeys.add(dedupeKey)

  const existingRows = existingVendorByItem.get(item.id) || []
  const aliasName = slugAliasMap[row.shopSlug]
  const normAlias = aliasName ? normKey(aliasName) : null

  const existing = existingRows.find(
    (e) => e.normVendor === normHeading || (normAlias && e.normVendor === normAlias),
  )
  if (existing) {
    if (existing.copper !== copper) {
      skippedDisagreements.push({
        itemId: item.id,
        itemName: item.name,
        shopSlug: row.shopSlug,
        shopName: shopHeading,
        existingVendorName: existing.vendorName,
        storedCopper: existing.copper,
        vulkkCopper: copper,
        vulkkPriceText: row.priceText,
        shopUrl: row.shopUrl,
      })
    } else {
      alreadyMatchedVendor++
    }
    continue
  }

  insertStmt.run(item.id, 'vendor', String(copper), copper, shopHeading)
  if (!existingVendorByItem.has(item.id)) existingVendorByItem.set(item.id, [])
  existingVendorByItem.get(item.id).push({
    vendorName: shopHeading,
    normVendor: normHeading,
    copper,
  })
  addedVendor.push({
    itemId: item.id,
    itemName: item.name,
    vendorName: shopHeading,
    copper,
    priceText: row.priceText,
    shopUrl: row.shopUrl,
  })
}

// 2. Merge VULKK item sell prices as kind='sell' (craftables + missing materials incl. Ladle)
function processSellRow(sourceTag, row) {
  if (row.sellText == null && row.sellCopper == null) return
  const copper = row.sellText != null ? vulkkPriceTextToCopper(row.sellText) : row.sellCopper
  if (copper == null || copper <= 0) return

  let resolved = resolveUniqueItem(row.name)
  if (resolved.status === 'ambiguous' && row.itemId) {
    const byId = db.prepare('SELECT id, name, cannot_sell FROM items WHERE id = ?').get(row.itemId)
    if (byId && byId.name.trim().toLowerCase() === String(row.name ?? '').trim().toLowerCase() && resolved.ids.includes(byId.id)) {
      resolved = { status: 'unique', item: byId }
    }
  }
  if (resolved.status === 'ambiguous') {
    skippedAmbiguousNames.push({
      source: sourceTag,
      itemName: row.name,
      copper,
      itemUrl: row.itemUrl,
      matchedIds: resolved.ids,
    })
    return
  }
  if (resolved.status === 'unmatched') {
    skippedUnmatchedNames.push({
      source: sourceTag,
      itemName: row.name,
      copper,
      itemUrl: row.itemUrl,
    })
    return
  }

  const item = resolved.item
  if (item.cannot_sell) {
    skippedCannotSell.push({
      source: sourceTag,
      itemId: item.id,
      itemName: item.name,
      copper,
      itemUrl: row.itemUrl,
    })
    return
  }

  const existingSells = existingSellByItem.get(item.id) || []
  if (existingSells.length > 0) {
    const matchesAny = existingSells.some((s) => s.copper === copper)
    if (!matchesAny) {
      skippedSellDisagreements.push({
        source: sourceTag,
        itemId: item.id,
        itemName: item.name,
        storedSells: existingSells,
        vulkkCopper: copper,
        vulkkSellText: row.sellText,
        itemUrl: row.itemUrl,
      })
    } else {
      alreadyHadSell++
    }
    return
  }

  insertStmt.run(item.id, 'sell', String(copper), copper, row.itemUrl)
  existingSellByItem.set(item.id, [{ vendorName: row.itemUrl, copper }])
  addedSell.push({
    source: sourceTag,
    itemId: item.id,
    itemName: item.name,
    copper,
    sellText: row.sellText,
    vendorName: row.itemUrl,
  })
}

for (const row of readJsonl(CRAFT_SELL_PATH)) {
  processSellRow('craftable-sell', row)
}
for (const row of readJsonl(MAT_SELL_PATH)) {
  processSellRow('material-sell', row)
}

db.exec('COMMIT')
db.close()

const report = {
  counts: {
    addedByKind: {
      vendor: addedVendor.length,
      sell: addedSell.length,
    },
    skippedDisagreements: skippedDisagreements.length,
    skippedSellDisagreements: skippedSellDisagreements.length,
    skippedAmbiguousNames: skippedAmbiguousNames.length,
    skippedNonCopperCurrencies: skippedNonCopperCurrencies.length,
    skippedCannotSell: skippedCannotSell.length,
    skippedUnmatchedNames: skippedUnmatchedNames.length,
    alreadyMatchedVendor,
    alreadyHadSell,
  },
  nonCopperByCurrency,
  skippedDisagreements,
  skippedSellDisagreements,
  skippedAmbiguousNames,
  skippedNonCopperCurrencies,
  skippedCannotSell,
  skippedUnmatchedNames,
  addedVendorCount: addedVendor.length,
  addedSellCount: addedSell.length,
  addedVendorSample: addedVendor.slice(0, 20),
  addedSellSample: addedSell.slice(0, 20),
}

writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report.counts, null, 2))
console.log('Non-copper by currency:', nonCopperByCurrency)
console.log('First 5 disagreements:', skippedDisagreements.slice(0, 5))
