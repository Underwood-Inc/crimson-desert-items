// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, soldByCatalogTokenToCopper } from './storedPriceTokens.ts'
import {
  expandShopLabel,
  sanitizeShopDisplayName,
  normalizeVendorShop,
  vendorShopNamesMatch,
  isCatalogShopRoleSeller,
  isGenericVendorRoleSeller,
  isRegionShortGeneralToken,
  looksLikeSellerToken,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import { storeSellerLabel } from './internalCodeLabel.ts'
import { isBarePriceToken, scrapedShopMatchesLabel, scrapedVendorQuoteForShop } from './soldByVendorPriceCore.ts'
import { smugglerNormKey } from './soldByVendorQuoteParse.ts'

export function sellerAdjacentToShopInTokens(
  tokens: string[],
  scrapedShop: string,
  vendorShopAliases: ReadonlyMap<string, string>,
): string {
  const target = normalizeVendorShop(scrapedShop)
  const targetSmuggler = smugglerNormKey(scrapedShop)
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const seller = (tokens[i] ?? '').trim()
    const shopTok = (tokens[i + 1] ?? '').trim()
    if (!seller || !shopTok || isBarePriceToken(seller) || isBarePriceToken(shopTok)) continue
    if (!looksLikeSellerToken(seller) || seller.length > 40) continue
    const expanded = normalizeVendorShop(
      expandShopWithAliases(expandShopLabel(shopTok, seller), vendorShopAliases),
    )
    if (
      expanded === target ||
      smugglerNormKey(expanded) === targetSmuggler ||
      vendorShopNamesMatch(expanded, target) ||
      scrapedShopMatchesLabel(expanded, scrapedShop, vendorShopAliases)
    ) {
      return seller
    }
  }
  return ''
}

export function resolveScrapedVendorRow(
  scrapedShop: string,
  storedPairs: VendorListingRow[],
  copper: number,
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  catalogTokens: string[] = [],
): { seller: string; shop: string } {
  const seller = sellerForShop(scrapedShop, storedPairs, copper, vendorShopAliases)
  if (seller) {
    for (const stored of storedPairs) {
      if (stored.seller.trim() !== seller) continue
      const shop = canonicalProvisionerShop(seller, stored.shop, readableBySeller, vendorShopAliases)
      if (
        isShortGeneralShop(stored.shop.trim()) &&
        normalizeVendorShop(shop) === normalizeVendorShop(scrapedShop)
      ) {
        return { seller: '', shop: scrapedShop }
      }
      return { seller, shop }
    }
    return {
      seller,
      shop: canonicalProvisionerShop(seller, scrapedShop, readableBySeller, vendorShopAliases),
    }
  }
  const scrapedNorm = scrapedShop.trim().toLowerCase()
  if (scrapedNorm === 'equipment shop') {
    for (const stored of storedPairs) {
      const storedSeller = stored.seller.trim()
      if (!storedSeller || !stored.priceText) continue
      const storedCopper = soldByCatalogTokenToCopper(stored.priceText, null)
      if (storedCopper != null && storedCopper !== copper) continue
      const expanded = expandShopLabel(stored.shop, storedSeller)
      if (!/equipment shop/i.test(expanded)) continue
      return { seller: storedSeller, shop: expanded }
    }
    for (const stored of storedPairs) {
      const storedSeller = stored.seller.trim()
      if (!storedSeller) continue
      const expanded = expandShopLabel(stored.shop, storedSeller)
      if (/equipment shop/i.test(expanded)) {
        return { seller: storedSeller, shop: expanded }
      }
    }
  }
  const adjacent =
    catalogTokens.length > 0
      ? sellerAdjacentToShopInTokens(catalogTokens, scrapedShop, vendorShopAliases)
      : ''
  if (adjacent) {
    return {
      seller: adjacent,
      shop: canonicalProvisionerShop(adjacent, scrapedShop, readableBySeller, vendorShopAliases),
    }
  }
  return { seller, shop: scrapedShop }
}

export function storedShopNorm(
  row: VendorListingRow,
  vendorShopAliases: ReadonlyMap<string, string>,
): string {
  return normalizeVendorShop(
    expandShopWithAliases(expandShopLabel(row.shop, row.seller), vendorShopAliases),
  )
}

export function sellerForShop(
  shop: string,
  stored: VendorListingRow[],
  priceCopper?: number | null,
  vendorShopAliases: ReadonlyMap<string, string> = new Map(),
): string {
  const key = normalizeVendorShop(shop)
  if (priceCopper != null) {
    for (const row of stored) {
      if (!row.seller.trim() || !row.priceText) continue
      const copper = bareStoredPriceToCopper(row.priceText)
      if (copper !== priceCopper) continue
      const expanded = storedShopNorm(row, vendorShopAliases)
      if (expanded === key || normalizeVendorShop(row.shop) === key) {
        return row.seller.trim()
      }
    }
  }
  for (const row of stored) {
    const rowKey = storedShopNorm(row, vendorShopAliases)
    if ((rowKey === key || smugglerNormKey(rowKey) === smugglerNormKey(shop)) && row.seller.trim()) {
      return row.seller.trim()
    }
  }
  for (const row of stored) {
    if (row.seller.trim() && normalizeVendorShop(row.shop) === key) return row.seller.trim()
  }
  const streetMatch = shop.match(/Street Vendor #(\d+)/i)
  if (streetMatch) {
    for (const row of stored) {
      if (!row.seller.trim()) continue
      const num = row.shop.trim().match(/(?:South|North|Desert)\s*(\d+)\s*StreetVendor/i)?.[1]
      if (num === streetMatch[1]) return row.seller.trim()
    }
  }
  return ''
}

export function catalogShopRoleSellerForShop(
  displayShop: string,
  storedPairs: VendorListingRow[],
  vendorShopAliases: ReadonlyMap<string, string>,
): string {
  const key = normalizeVendorShop(displayShop)
  for (const row of storedPairs) {
    const seller = row.seller.trim()
    if (!isCatalogShopRoleSeller(seller)) continue
    const expanded = normalizeVendorShop(
      expandShopWithAliases(expandShopLabel(row.shop, seller), vendorShopAliases),
    )
    if (expanded === key || vendorShopNamesMatch(expanded, key)) return seller
  }
  return ''
}

export function skipCatalogShopRoleSellerForScrapedRow(
  catalogSeller: string,
  storedShopToken: string,
  rowShop: string,
  vendorQuotes: ScrapedPriceQuote[],
  vendorShopAliases: ReadonlyMap<string, string>,
): boolean {
  if (!isCatalogShopRoleSeller(catalogSeller)) return false
  if (!isShortGeneralShop(storedShopToken.trim())) return false
  const scraped = scrapedVendorQuoteForShop(rowShop, vendorQuotes, vendorShopAliases)
  if (!scraped) return false
  return normalizeVendorShop(scraped.label) === normalizeVendorShop(rowShop)
}


export function ronnieGreymaneCookShop(
  seller: string,
  shop: string,
  storedPairs: VendorListingRow[],
  catalogTokens: string[] = [],
): string {
  if (seller.trim() !== 'Ronnie' || !/camp grocery/i.test(shop)) return shop
  const hasGreymaneCook =
    storedPairs.some(
      (pair) =>
        pair.seller.trim() === 'Ronnie' &&
        /Greymane Castle Cook|Greymane Cook|Housing Grocery/i.test(pair.shop),
    ) ||
    catalogTokens.some((token) => /^(Greymane Cook|Housing Grocery|Greymane Castle Cook)$/i.test(token.trim()))
  if (hasGreymaneCook) return 'Greymane Castle Cook'
  return shop
}


export function sanitizeVendorShopLabel(shop: string): string {
  const sh = shop.trim()
  if (!sh) return ''
  if (/^store_/i.test(sh)) return storeSellerLabel(sh)
  return sh
}


export function normalizeSellerShop(seller: string, shop: string): { seller: string; shop: string } {
  let s = sanitizeVendorSeller(seller, shop)
  let sh = sanitizeVendorShopLabel(shop)
  if (!sh) return { seller: s, shop: '' }
  if (!s) return { seller: '', shop: sh }
  if (s.toLowerCase() === sh.toLowerCase()) return { seller: s, shop: '' }
  if (normalizeVendorShop(s) === normalizeVendorShop(sh)) {
    if (isCatalogShopRoleSeller(s)) return { seller: s, shop: sh }
    return { seller: s, shop: '' }
  }
  return { seller: s, shop: sh }
}


export function isShortGeneralShop(shop: string): boolean {
  return isRegionShortGeneralToken(shop) || /\bGeneral$/i.test(shop.trim())
}

export function sanitizeVendorSeller(seller: string, shop: string): string {
  const text = seller.trim()
  if (!text) return ''
  if (/^Street Vendor$/i.test(text) && /Street Vendor/i.test(shop)) return ''
  if (isGenericVendorRoleSeller(text)) return ''
  if (isRegionShortGeneralToken(text) && /Street Vendor/i.test(shop)) return ''
  if (/^(?:Southern|Northern|Desert) Street Vendor$/i.test(text) && /Street Vendor #/i.test(shop)) {
    return ''
  }
  if (/^store_/i.test(text)) return storeSellerLabel(text)
  return text
}


export function buildSellerReadableProvisionerShop(storedPairs: VendorListingRow[]): Map<string, string> {
  const bySeller = new Map<string, string>()
  for (const row of storedPairs) {
    const seller = row.seller.trim()
    if (!seller || !row.priceText) continue
    const shop = expandShopLabel(row.shop, seller)
    if (isShortGeneralShop(row.shop) || isShortGeneralShop(shop)) continue
    if (
      !/Provisioner|Consumables|Equipment Shop|Fishing Dock|Smuggler|Tavern|Tailor|Barber|Grocery|Butchery|Craftsman|Lapidarist|Cook|Nonghyeop/i.test(
        shop,
      )
    ) {
      continue
    }
    const existing = bySeller.get(seller)
    if (!existing || shop.length > existing.length) bySeller.set(seller, shop)
  }
  return bySeller
}

export function resolveBareRoleShopLabel(
  seller: string,
  shop: string,
  readableBySeller: Map<string, string>,
  storedPairs: VendorListingRow[],
): string {
  const bare = shop.trim()
  if (/^Greymane Cook$/i.test(expandShopLabel(bare, seller))) {
    return expandShopLabel('Greymane Cook', seller)
  }
  if (!/^(Smuggler|Cook|Tavern)$/i.test(bare)) return shop
  const sellerText = seller.trim()
  if (bare === 'Cook' && sellerText) {
    const stored = storedPairs.find((entry) => entry.seller.trim() === sellerText)
    if (stored?.shop.trim()) return expandShopLabel(stored.shop, sellerText)
  }
  if (bare === 'Tavern' && sellerText) {
    const regional = expandShopLabel('Tavern', sellerText)
    if (regional !== 'Tavern') return regional
  }
  if (sellerText) {
    const readable = readableBySeller.get(sellerText)
    if (readable && new RegExp(`${bare}$`, 'i').test(readable)) return readable
  }
  for (const stored of storedPairs) {
    if (sellerText && stored.seller.trim() !== sellerText) continue
    if (/BlackMarket$/i.test(stored.shop) && bare === 'Smuggler') {
      const readable = readableBySeller.get(stored.seller.trim())
      if (readable && /Smuggler/i.test(readable)) return readable
    }
    const expanded = expandShopLabel(stored.shop, stored.seller)
    if (new RegExp(`${bare}$`, 'i').test(expanded)) return expanded
  }
  return shop
}

export function storedShopTokenForSeller(seller: string, storedPairs: VendorListingRow[]): string | null {
  const sellerText = seller.trim()
  if (!sellerText) return null
  const rows = storedPairs.filter((entry) => entry.seller.trim() === sellerText && entry.shop.trim())
  const campGrocery = rows.find((entry) => /^Camp Grocery$/i.test(entry.shop.trim()))
  if (campGrocery) return campGrocery.shop.trim()
  const cattower = rows.find((entry) => /cattower shop/i.test(entry.shop.trim()))
  if (cattower) return cattower.shop.trim()
  return rows[0]?.shop.trim() ?? null
}

export function canonicalProvisionerShop(
  seller: string,
  shop: string,
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  storedPairs: VendorListingRow[] = [],
): string {
  const sellerText = seller.trim()
  const storedShop = storedShopTokenForSeller(sellerText, storedPairs)
  let shopText = sanitizeShopDisplayName(shop)
  if (sellerText === 'Ava' && /^tavern\s*\(/i.test(shopText.trim()) && storedPairs.some((p) => p.seller === 'Ava' && p.shop === 'Pai Tavern')) {
    shopText = 'Pai Tavern'
  }
  if (sellerText === 'Anne' && /^tavern\s*\(/i.test(shopText.trim()) && storedPairs.some((p) => p.seller === 'Anne' && p.shop === 'Del Tavern')) {
    shopText = 'Del Tavern'
  }
  if (storedShop && sellerText) {
    if (
      /^Cook$/i.test(shopText) ||
      /pet furniture shop/i.test(shopText) ||
      /^tavern\s*\(/i.test(shopText.trim())
    ) {
      shopText = storedShop
    }
    if (/cattower/i.test(storedShop) && /pet furniture shop/i.test(shopText)) {
      shopText = storedShop
    }
    if (
      storedShop &&
      sellerText &&
      /^tavern\s*\(/i.test(shopText.trim()) &&
      /tavern$/i.test(storedShop.trim())
    ) {
      shopText = storedShop
    }
  }
  if (/BlackMarket$/i.test(shopText) && sellerText) {
    const readable = readableBySeller.get(sellerText)
    if (readable && /Smuggler$/i.test(readable)) shopText = readable
  }
  const fromShortToken = expandShopLabel(shopText, sellerText)
  if (
    /Tailor's Shop|Barber Shop|Lapidarist|Craftsman|Wildlife Park|Tavern|Brewer|Cook$/i.test(fromShortToken)
  ) {
    shopText = fromShortToken
  } else {
    const readableRaw = sellerText ? readableBySeller.get(sellerText) : undefined
    const readable =
      readableRaw && !/\d+(?:\.\d+)?/.test(readableRaw) && (readableRaw.match(/Tavern/gi) ?? []).length <= 1
        ? readableRaw
        : undefined
    if (readable) {
      if (isShortGeneralShop(shopText) || normalizeVendorShop(shopText) === normalizeVendorShop(readable)) {
        shopText = readable
      } else if (/Leather$/i.test(shopText) && /Tanner$/i.test(readable)) {
        shopText = readable
      } else if (
        /Costume$|Accessory$|Barber$|Jeweler$/i.test(shopText) &&
        /Tailor's Shop|Barber Shop|Lapidarist|Craftsman/i.test(readable)
      ) {
        shopText = readable
      }
    }
  }
  let expanded = expandShopLabel(shopText, sellerText)
  const chainedShop = expanded.match(/(.+Shop)\s+(.+Shop)$/i)
  const chainedLong = chainedShop?.[2]
  const chainedShort = chainedShop?.[1]
  if (chainedLong && chainedShort && chainedLong.length > chainedShort.length) {
    expanded = chainedLong
  }
  const aliased = expandShopWithAliases(expanded, vendorShopAliases)
  return sanitizeShopDisplayName(
    resolveBareRoleShopLabel(sellerText, aliased, readableBySeller, storedPairs),
  )
}

export function rowMergeKey(
  seller: string,
  shop: string,
  copper: number | null,
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  storedPairs: VendorListingRow[] = [],
): string {
  const canonical = canonicalProvisionerShop(
    seller,
    shop,
    readableBySeller,
    vendorShopAliases,
    storedPairs,
  )
  const copperPart = copper == null ? '' : String(copper)
  return `${seller.trim().toLowerCase()}|${normalizeVendorShop(canonical)}|${copperPart}`
}

