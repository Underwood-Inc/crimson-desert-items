import type { SqlClient } from '../../plugs/sqlite/sqlClient.ts'
import { normalizeVendorShop } from './vendorPresentation.ts'
import { pairVendorTokens } from './vendorPresentation.ts'

function shopsFromLinesJson(linesJson: string | null): Array<{ seller: string; shop: string }> {
  let lines: unknown[] = []
  try {
    lines = JSON.parse(linesJson ?? '[]') as unknown[]
  } catch {
    return []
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
  if (tokens.length === 0) return []
  return pairVendorTokens(tokens).vendors.map((row) => ({
    seller: row.seller.trim(),
    shop: row.shop.trim(),
  }))
}

function rememberAlias(map: Map<string, string>, shortShop: string, longShop: string) {
  const shortText = shortShop.trim()
  const longText = longShop.trim()
  if (!shortText || !longText || shortText === longText) return
  const key = normalizeVendorShop(shortText)
  const longNorm = normalizeVendorShop(longText)
  if (longNorm.length <= key.length) return
  const existing = map.get(key)
  if (!existing || longText.length > existing.length) map.set(key, longText)
}

export function buildVendorShopAliasIndex(db: SqlClient): ReadonlyMap<string, string> {
  const bySeller = new Map<string, Set<string>>()
  const rows = db.all<{ lines_json: string | null }>(
    `SELECT lines_json FROM item_sections WHERE title = 'Sold By'
     UNION ALL
     SELECT lines_json FROM item_vendors_full`,
  )
  for (const row of rows) {
    for (const pair of shopsFromLinesJson(row.lines_json)) {
      if (!pair.shop) continue
      const list = bySeller.get(pair.seller) ?? new Set<string>()
      list.add(pair.shop)
      bySeller.set(pair.seller, list)
    }
  }

  const aliases = new Map<string, string>()
  for (const [, shops] of bySeller) {
    const shopList = [...shops]
    const smugglers = shopList.filter((shop) => /Smuggler$/i.test(shop) && !/BlackMarket/i.test(shop))
    const blackMarkets = shopList.filter((shop) => /BlackMarket$/i.test(shop))
    for (const shortShop of blackMarkets) {
      const match = smugglers[0]
      if (match) rememberAlias(aliases, shortShop, match)
    }
    const equipment = shopList.filter((shop) => /Equipment Shop$/i.test(shop))
    const shortEquipment = shopList.filter(
      (shop) => /Equipment$/i.test(shop) && !/Equipment Shop$/i.test(shop),
    )
    for (const shortShop of shortEquipment) {
      const match = equipment.find((shop) => shop.toLowerCase().includes(shortShop.toLowerCase().replace(/ equipment$/i, '')))
      if (match) rememberAlias(aliases, shortShop, match)
    }
    const tanners = shopList.filter((shop) => /Tanner$/i.test(shop))
    const leathers = shopList.filter((shop) => /Leather$/i.test(shop))
    for (const shortShop of leathers) {
      if (tanners[0]) rememberAlias(aliases, shortShop, tanners[0])
    }
    const outfitters = shopList.filter((shop) => /Outfitter$/i.test(shop))
    const campEquip = shopList.filter((shop) => /^Camp Equipment$/i.test(shop))
    for (const shortShop of campEquip) {
      if (outfitters[0]) rememberAlias(aliases, shortShop, outfitters[0])
    }
    const readableShops = shopList.filter((shop) =>
      /'s Shop|Barber Shop|Lapidarist|Craftsman|Grocer's Shop|Butchery|Nonghyeop|Witch's Workshop/i.test(shop),
    )
    const shortShops = shopList.filter((shop) =>
      /(?:Costume|Accessory|Barber|Jeweler|Cook|Grocery|Witch)$/i.test(shop) &&
      !/'s Shop|Barber Shop|Lapidarist|Craftsman/i.test(shop),
    )
    for (const shortShop of shortShops) {
      const match =
        readableShops.find((long) => {
          const shortNorm = normalizeVendorShop(shortShop)
          const longNorm = normalizeVendorShop(long)
          return longNorm.includes(shortNorm.replace(/ (costume|accessory|barber|jeweler)$/i, '')) || longNorm.length > shortNorm.length + 4
        }) ?? readableShops[0]
      if (match) rememberAlias(aliases, shortShop, match)
    }
  }
  return aliases
}

export function expandShopWithAliases(shop: string, aliases: ReadonlyMap<string, string>): string {
  const trimmed = shop.trim()
  if (!trimmed) return trimmed
  return aliases.get(normalizeVendorShop(trimmed)) ?? trimmed
}