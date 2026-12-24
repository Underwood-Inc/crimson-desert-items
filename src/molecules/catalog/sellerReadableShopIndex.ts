import type { SqlClient } from '../../plugs/sqlite/sqlClient.ts'
import { normalizeVendorShop } from './vendorPresentation.ts'
import {
  pairVendorTokens,
  parseDuplicateSellerSoldByLine,
  parseMashedDuplicateSoldByToken,
  parseMashedSoldByToken,
  parseSellerShopAfterRequirementLine,
  parseSpacedSoldByLine,
} from './vendorPresentation.ts'

const READABLE_SHOP_SUFFIX =
  /(?:Provisioner'?s Shop|Equipment Shop|Tailor's Shop|Barber Shop|Lapidarist|Craftsman|Consumables|Smuggler|Fishing Dock Vendor|Dock Vendor|Tavern|Brewer|Saddlery|Harness)$/

const MASHED_SELLER_SHOP_RE =
  /^([A-Z][a-z]+)((?:[A-Z][\w\s'’]+?)(?:Shop|Smuggler|Vendor|Consumables))(?:After Enlightenment|Trust\s+\d+\s+with\s+.+?)?(\d+(?:\.\d+)?)$/

function isShortGeneralShop(shop: string): boolean {
  return /\bGeneral$/i.test(shop.trim())
}

function isPollutedReadableShop(shop: string): boolean {
  const text = shop.trim()
  if (!text) return true
  if (/\d+(?:\.\d+)?/.test(text)) return true
  if ((text.match(/Tavern/gi) ?? []).length > 1) return true
  if (text.length > 72) return true
  return false
}

function isReadableCatalogShop(shop: string): boolean {
  const text = shop.trim()
  if (!text || isShortGeneralShop(text)) return false
  if (isPollutedReadableShop(text)) return false
  return READABLE_SHOP_SUFFIX.test(text)
}

function shopPreferenceRank(shop: string): number {
  if (/BlackMarket$/i.test(shop)) return 0
  if (/Leather$/i.test(shop)) return 1
  if (/Equipment$/i.test(shop) && !/Equipment Shop$/i.test(shop)) return 2
  if (/Smuggler$/i.test(shop)) return 5
  if (/Tailor's Shop|Barber Shop|Lapidarist|Craftsman/i.test(shop)) return 6
  if (/Equipment Shop$/i.test(shop) || /Tanner$/i.test(shop) || /Outfitter$/i.test(shop)) return 4
  return 3
}

function rememberSellerShop(map: Map<string, string>, seller: string, shop: string) {
  const sellerText = seller.trim()
  const shopText = shop.trim()
  if (!sellerText || !shopText) return
  if (sellerText === shopText && /Apiary Owner$/i.test(sellerText)) return
  if (/BlackMarket$/i.test(shopText)) return
  if (!isReadableCatalogShop(shopText) && !/Tanner$/i.test(shopText) && !/Outfitter$/i.test(shopText)) return
  const existing = map.get(sellerText)
  if (!existing) {
    map.set(sellerText, shopText)
    return
  }
  const preferNew =
    shopPreferenceRank(shopText) > shopPreferenceRank(existing) ||
    (shopPreferenceRank(shopText) === shopPreferenceRank(existing) && shopText.length > existing.length)
  if (preferNew) map.set(sellerText, shopText)
}

export function sellerShopPairsFromSoldByLine(line: string): Array<{ seller: string; shop: string }> {
  const pairs: Array<{ seller: string; shop: string }> = []
  for (const row of [
    ...parseSpacedSoldByLine(line),
    ...parseDuplicateSellerSoldByLine(line),
    ...parseSellerShopAfterRequirementLine(line),
  ]) {
    pairs.push({ seller: row.seller, shop: row.shop })
  }
  const trimmed = line.trim()
  const mashedDup = parseMashedDuplicateSoldByToken(trimmed)
  if (mashedDup) pairs.push({ seller: mashedDup.seller, shop: mashedDup.shop })
  const mashed = parseMashedSoldByToken(trimmed)
  if (mashed) pairs.push({ seller: mashed.seller, shop: mashed.shop })
  const mashedGate = trimmed.match(MASHED_SELLER_SHOP_RE)
  if (mashedGate?.[1] && mashedGate[2]) {
    pairs.push({ seller: mashedGate[1].trim(), shop: mashedGate[2].trim() })
  }
  return pairs
}

export function buildSellerReadableShopIndex(db: SqlClient): ReadonlyMap<string, string> {
  const map = new Map<string, string>()
  const rows = db.all<{ lines_json: string | null }>(
    `SELECT lines_json FROM item_sections WHERE title = 'Sold By'
     UNION ALL
     SELECT lines_json FROM item_vendors_full`,
  )
  for (const row of rows) {
    let lines: unknown[] = []
    try {
      lines = JSON.parse(row.lines_json ?? '[]') as unknown[]
    } catch {
      continue
    }
    const tokens = lines
      .map((entry) =>
        typeof entry === 'number' && Number.isFinite(entry)
          ? String(entry)
          : typeof entry === 'string'
            ? entry
            : '',
      )
      .filter((entry) => entry.length > 0)
    const stringEntries = lines.filter((entry): entry is string => typeof entry === 'string')
    if (tokens.length > 0) {
      for (const vendor of pairVendorTokens(tokens).vendors) {
        rememberSellerShop(map, vendor.seller, vendor.shop)
      }
    }
    if (stringEntries.length === lines.length && stringEntries.length > 0 && stringEntries.length <= 12) {
      const joined = stringEntries.join(' ')
      if (joined.length <= 160) {
        for (const pair of sellerShopPairsFromSoldByLine(joined)) {
          rememberSellerShop(map, pair.seller, pair.shop)
        }
      }
    }
    for (const entry of stringEntries) {
      if (!entry.trim()) continue
      for (const pair of sellerShopPairsFromSoldByLine(entry)) {
        rememberSellerShop(map, pair.seller, pair.shop)
      }
    }
  }
  return map
}

export function sellerForReadableShop(
  shop: string,
  sellerReadableShops: ReadonlyMap<string, string>,
): string {
  const target = normalizeVendorShop(shop)
  for (const [seller, readable] of sellerReadableShops) {
    if (normalizeVendorShop(readable) === target) return seller
  }
  return ''
}