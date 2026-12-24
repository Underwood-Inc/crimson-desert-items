// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import {
  expandShopLabel,
  normalizeVendorShop,
  isQuestRequirementProse,
  isOwnerShorthandToken,
  isNamedFarmOrApiaryOwner,
  isRegionShortGeneralToken,
  SOLD_BY_CONTEXT_TAGS,
  isBrokenStreetVendorParseRow,
  isGluedPriceVendorRow,
  isFragmentaryVendorShopRow,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import { isBarePriceToken } from './soldByVendorPriceCore.ts'

export function pricedRowsFromDuplicateTokens(tokens: string[]): VendorListingRow[] {
  const rows: VendorListingRow[] = []
  for (let index = 0; index < tokens.length - 2; index += 1) {
    const seller = (tokens[index] ?? '').trim()
    const shopToken = (tokens[index + 1] ?? '').trim()
    if (!seller || seller !== shopToken) continue
    let priceIndex = index + 2
    const between = (tokens[priceIndex] ?? '').trim()
    if (/^Trust\s+\d+\s+with\b/i.test(between)) priceIndex += 1
    const priceToken = tokens[priceIndex] ?? ''
    const copper = bareStoredPriceToCopper(priceToken)
    if (copper == null) continue
    rows.push({
      seller,
      shop: expandShopLabel(shopToken, seller),
      priceText: priceToken,
      priceLabel: 'Buy from vendor',
    })
  }
  return rows
}

export function sellerForStreetVendorFromTokens(tokens: string[], shop: string): string {
  const numberMatch = shop.match(/Street Vendor #(\d+)/i)
  if (!numberMatch) return ''
  const number = numberMatch[1]
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? ''
    const short = token.match(/^South\s*(\d+)\s*StreetVendor$/i)
    if (short?.[1] !== number) continue
    for (let back = index - 1; back >= 0; back -= 1) {
      const prev = (tokens[back] ?? '').trim()
      if (!prev || /^Street Vendor$/i.test(prev)) continue
      if (/StreetVendor$/i.test(prev)) break
      if (
        /^[A-Z]/.test(prev) &&
        prev.length <= 32 &&
        !/^Trust\b/i.test(prev) &&
        !isRegionShortGeneralToken(prev)
      ) {
        return prev
      }
    }
    for (let forward = index + 1; forward < tokens.length; forward += 1) {
      const next = (tokens[forward] ?? '').trim()
      if (/^Street Vendor$/i.test(next)) break
      if (/StreetVendor$/i.test(next)) continue
      if (isBarePriceToken(next)) break
      if (
        /^[A-Z]/.test(next) &&
        next.length <= 32 &&
        !/^Trust\b/i.test(next) &&
        !isRegionShortGeneralToken(next)
      ) {
        return next
      }
    }
  }
  return ''
}


export function expandStoredSeparators(tokens: string[]): string[] {
  return tokens.flatMap((token) => {
    if (!token.includes(' · ')) return [token]
    const trimmed = token.trim()
    if (isQuestRequirementProse(trimmed) || /^After\b.+\bUntil\b/i.test(trimmed)) return [token]
    const parts = token.split(' · ').map((part) => part.trim()).filter(Boolean)
    return parts.length > 1 ? parts : [token]
  })
}


export function filterVendorListingRows(rows: VendorListingRow[]): VendorListingRow[] {
  return rows.filter((row) => {
    if (isBrokenStreetVendorParseRow(row)) return false
    if (isGluedPriceVendorRow(row)) return false
    if (isFragmentaryVendorShopRow(row, rows)) return false
    if (isOwnerShorthandToken(row.seller) && isNamedFarmOrApiaryOwner(row.shop)) return false
    return true
  })
}

/** For each seller, map short catalog tokens (e.g. Her General) to the stored readable shop name with a price. */

export function isSkippableProseLine(line: string): boolean {
  const text = line.trim()
  if (!text) return true
  if (SOLD_BY_CONTEXT_TAGS.has(text)) return true
  if (/^show all\s+\d+\s+vendors?$/i.test(text)) return true
  if (/^Cook$/i.test(text)) return true
  if (/^Housing Grocery$/i.test(text) || /^Camp Grocery$/i.test(text)) return true
  if (/^Tavern$/i.test(text)) return true
  if (/^(Street Vendor|Southern Street Vendor|Northern Street Vendor|Desert Street Vendor)$/i.test(text)) {
    return true
  }
  if (isOwnerShorthandToken(text)) return true
  if (/BlackMarket$/i.test(text)) return true
  if (/^Mirage Merchant$/i.test(text)) return true
  if (/Smuggler$/i.test(text) && !/\bat\b/i.test(text)) return true
  return false
}

