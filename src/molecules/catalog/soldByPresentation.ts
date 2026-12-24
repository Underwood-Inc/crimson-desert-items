import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, soldByCatalogTokenToCopper } from './craftingCost.ts'
import { toCopper } from './currency.ts'
import type { SectionEntry, SectionPresentation } from './sectionView.ts'
import { sellPriceRowFromCopper, sellPriceSectionEntry } from './sellPricePresentation.ts'
import {
  expandShopLabel,
  sanitizeShopDisplayName,
  normalizeVendorShop,
  vendorShopNamesMatch,
  pairVendorTokens,
  parseMashedSoldByToken,
  parseMashedDuplicateSoldByToken,
  parseDuplicateSellerSoldByLine,
  parseSellerShopAfterRequirementLine,
  parseSpacedSoldByLine,
  isBrokenStreetVendorParseRow,
  isGluedPriceVendorRow,
  isFragmentaryVendorShopRow,
  isMashedSoldBySpacedLine,
  isQuestRequirementProse,
  parseGluedSellerShopRequirementLine,
  isGenericVendorRoleSeller,
  isNamedFarmOrApiaryOwner,
  isOwnerShorthandToken,
  isRegionShortGeneralToken,
  isCatalogShopRoleSeller,
  looksLikeSellerToken,
  SOLD_BY_CONTEXT_TAGS,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { sellerForReadableShop } from './sellerReadableShopIndex.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import { storeSellerLabel } from './internalCodeLabel.ts'

function pricedRowsFromDuplicateTokens(tokens: string[]): VendorListingRow[] {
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

function sellerForStreetVendorFromTokens(tokens: string[], shop: string): string {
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

function isBarePriceToken(token: string): boolean {
  return bareStoredPriceToCopper(token) != null
}

function scrapedShopMatchesLabel(
  shop: string,
  quoteLabel: string,
  vendorShopAliases: ReadonlyMap<string, string>,
): boolean {
  const shopNorm = normalizeVendorShop(expandShopWithAliases(shop, vendorShopAliases))
  const labelNorm = normalizeVendorShop(quoteLabel)
  if (shopNorm === labelNorm) return true
  if (labelNorm === 'smuggler' && shopNorm !== 'smuggler') return false
  if (shopNorm === 'smuggler' && labelNorm !== 'smuggler') return false
  return vendorShopNamesMatch(shopNorm, labelNorm)
}

function preferredVendorBuyPrices(
  row: SoldByVendorRow,
  prices: LabeledVendorPrice[],
  vendorQuotes: ScrapedPriceQuote[],
): LabeledVendorPrice[] {
  const buys = prices.filter((price) => price.label !== 'Sell price' && price.copper > 0)
  if (buys.length <= 1) return buys
  for (const quote of vendorQuotes) {
    if (quote.kind !== 'vendor') continue
    const copper = toCopper(quote.value, quote.currency)
    if (normalizeVendorShop(row.shop) !== normalizeVendorShop(quote.label)) continue
    const match = buys.find((price) => price.copper === copper)
    if (match) return [match]
  }
  for (const quote of vendorQuotes) {
    if (quote.kind !== 'vendor') continue
  const parsed = parseShopQuoteLabel(quote.label)
    if (!parsed.seller || parsed.seller !== row.seller.trim()) continue
    const copper = toCopper(quote.value, quote.currency)
    const match = buys.find((price) => price.copper === copper)
    if (match) return [match]
  }
  return [buys.sort((a, b) => a.copper - b.copper)[0]!]
}

function storedPriceIsSellLeak(
  copper: number,
  sellCopper: number | null,
  vendorQuotes: ScrapedPriceQuote[],
  shop: string,
  vendorShopAliases: ReadonlyMap<string, string>,
): boolean {
  if (sellCopper == null || copper !== sellCopper) return false
  for (const quote of vendorQuotes) {
    if (quote.kind !== 'vendor') continue
    if (!scrapedShopMatchesLabel(shop, quote.label, vendorShopAliases)) continue
    const quoteCopper = toCopper(quote.value, quote.currency)
    return quoteCopper !== sellCopper
  }
  return false
}

function scrapedVendorQuoteForShop(
  shop: string,
  vendorQuotes: ScrapedPriceQuote[],
  vendorShopAliases: ReadonlyMap<string, string>,
): ScrapedPriceQuote | undefined {
  return vendorQuotes.find(
    (quote) => quote.kind === 'vendor' && scrapedShopMatchesLabel(shop, quote.label, vendorShopAliases),
  )
}

function expandStoredSeparators(tokens: string[]): string[] {
  return tokens.flatMap((token) => {
    if (!token.includes(' · ')) return [token]
    const trimmed = token.trim()
    if (isQuestRequirementProse(trimmed) || /^After\b.+\bUntil\b/i.test(trimmed)) return [token]
    const parts = token.split(' · ').map((part) => part.trim()).filter(Boolean)
    return parts.length > 1 ? parts : [token]
  })
}

export interface LabeledVendorPrice {
  label: string
  copper: number
}

export interface SoldByVendorRow {
  seller: string
  shop: string
  prices: LabeledVendorPrice[]
  requirement?: string
}

function parseShopQuoteLabel(label: string): { shop: string; seller: string } {
  const trimmed = label.trim()
  const paren = trimmed.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
  if (paren?.[1] && paren[2]) {
    const shopPart = paren[1].trim()
    const sellerPart = paren[2].trim()
    if (/^Tavern$/i.test(shopPart)) {
      return { shop: trimmed, seller: sellerPart }
    }
    if (/^(?:Cook|Smuggler)$/i.test(shopPart)) {
      return { shop: shopPart, seller: sellerPart }
    }
    return { shop: shopPart, seller: sellerPart }
  }
  if (isNamedFarmOrApiaryOwner(trimmed)) {
    return { shop: '', seller: trimmed }
  }
  return { shop: trimmed, seller: '' }
}

function smugglerNormKey(shop: string): string {
  return normalizeVendorShop(shop).replace(/\s*blackmarket$/, ' smuggler')
}

function sellerAdjacentToShopInTokens(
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

function resolveScrapedVendorRow(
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

function storedShopNorm(
  row: VendorListingRow,
  vendorShopAliases: ReadonlyMap<string, string>,
): string {
  return normalizeVendorShop(
    expandShopWithAliases(expandShopLabel(row.shop, row.seller), vendorShopAliases),
  )
}

function sellerForShop(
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

function catalogShopRoleSellerForShop(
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

function skipCatalogShopRoleSellerForScrapedRow(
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

function dropRedundantPricelessSellerRows(vendors: SoldByVendorRow[]): SoldByVendorRow[] {
  const sellersWithBuyPrice = new Set(
    vendors
      .filter((row) =>
        row.prices.some((price) => price.label !== 'Sell price' && price.copper > 0),
      )
      .map((row) => row.seller.trim().toLowerCase())
      .filter(Boolean),
  )
  return vendors.filter((row) => {
    const hasBuyPrice = row.prices.some((price) => price.label !== 'Sell price' && price.copper > 0)
    if (hasBuyPrice) return true
    if (row.requirement?.trim()) return true
    const seller = row.seller.trim().toLowerCase()
    if (!seller) return true
    if (!sellersWithBuyPrice.has(seller)) return true
    return false
  })
}

function pushUniquePrice(row: SoldByVendorRow, label: string, copper: number) {
  if (row.prices.some((price) => price.label === label && price.copper === copper)) return
  const scaleDup = row.prices.find(
    (price) =>
      price.label === label &&
      price.copper !== copper &&
      (price.copper === copper * 100 || copper === price.copper * 100),
  )
  if (scaleDup) {
    scaleDup.copper = Math.max(scaleDup.copper, copper)
    return
  }
  row.prices.push({ label, copper })
}

function collapseDuplicateBuyPrices(row: SoldByVendorRow): SoldByVendorRow {
  const buys = row.prices.filter((price) => price.label === 'Buy from vendor')
  if (buys.length <= 1) return row
  const best = buys.reduce((chosen, price) => (price.copper > chosen.copper ? price : chosen))
  return {
    ...row,
    prices: [...row.prices.filter((price) => price.label !== 'Buy from vendor'), best],
  }
}

export function vendorPriceLabel(
  copper: number,
  sellCopper: number | null,
  shop: string,
  quoteKind: 'vendor' | 'sell' = 'vendor',
): string {
  if (quoteKind === 'sell') return 'Sell price'
  if (
    /equipment shop/i.test(shop) &&
    !/tailor's shop|barber shop|lapidarist|craftsman/i.test(shop)
  ) {
    if (sellCopper != null && copper <= sellCopper) return 'Buy from vendor'
    if (sellCopper == null || copper > Math.max(sellCopper * 5, 500)) return 'Buyback price'
  }
  return 'Buy from vendor'
}

function ronnieGreymaneCookShop(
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

function sanitizeVendorShopLabel(shop: string): string {
  const sh = shop.trim()
  if (!sh) return ''
  if (/^store_/i.test(sh)) return storeSellerLabel(sh)
  return sh
}

function normalizeSellerShop(seller: string, shop: string): { seller: string; shop: string } {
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

function sortPrices(prices: LabeledVendorPrice[]): LabeledVendorPrice[] {
  const order = (label: string) =>
    label === 'Sell price' ? 0 : label === 'Buyback price' ? 1 : label === 'Buy from vendor' ? 2 : 3
  return [...prices].sort((a, b) => order(a.label) - order(b.label) || a.copper - b.copper)
}

function isShortGeneralShop(shop: string): boolean {
  return isRegionShortGeneralToken(shop) || /\bGeneral$/i.test(shop.trim())
}

function sanitizeVendorSeller(seller: string, shop: string): string {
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

function shopsMatchForStoredRequirement(storedShop: string, rowShop: string): boolean {
  const stored = normalizeVendorShop(storedShop)
  const row = normalizeVendorShop(rowShop)
  if (!stored || !row) return false
  if (stored === row || vendorShopNamesMatch(stored, row)) return true
  if (/street vendor #?\d*$/i.test(stored) && /street vendor #?\d*$/i.test(row)) {
    const storedRegion = stored.match(/^(southern|northern|desert)/)?.[1]
    const rowRegion = row.match(/^(southern|northern|desert)/)?.[1]
    return Boolean(storedRegion && storedRegion === rowRegion)
  }
  return false
}

function applyStoredRequirementsToVendors(
  storedPairs: VendorListingRow[],
  vendors: SoldByVendorRow[],
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
) {
  for (const stored of storedPairs) {
    const requirement = stored.requirement?.trim()
    if (!requirement) continue
    const seller = stored.seller.trim()
    const shop = canonicalProvisionerShop(
      seller,
      expandShopLabel(stored.shop, seller),
      readableBySeller,
      vendorShopAliases,
    )
    const row =
      vendors.find(
        (entry) =>
          shopsMatchForStoredRequirement(shop, entry.shop) ||
          (seller && entry.seller.trim() === seller && shopsMatchForStoredRequirement(shop, entry.shop)),
      ) ??
      vendors.find((entry) => seller && entry.seller.trim() === seller)
    if (row && !row.requirement) row.requirement = requirement
    const sharedShop =
      /stargazers' tavern|house grace tavern/i.test(normalizeVendorShop(shop)) ||
      (/street vendor/i.test(normalizeVendorShop(shop)) && !seller)
    if (sharedShop) {
      for (const entry of vendors) {
        if (entry.requirement?.trim()) continue
        if (shopsMatchForStoredRequirement(shop, entry.shop)) entry.requirement = requirement
      }
    }
  }
}

function attachRequirementsFromCatalogLines(
  allLines: string[],
  vendors: SoldByVendorRow[],
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
) {
  for (const raw of allLines) {
    const line = raw.trim()
    if (!line) continue
    for (const stored of parseSellerShopAfterRequirementLine(line)) {
      if (!stored.requirement) continue
      applyStoredRequirementsToVendors([stored], vendors, readableBySeller, vendorShopAliases)
    }
    const trust = line.match(/^Trust\s+\d+\s+with\s+(.+)$/i)
    if (trust?.[1]) {
      const owner = trust[1].trim()
      const row =
        vendors.find((entry) => entry.seller.trim().toLowerCase() === owner.toLowerCase()) ??
        vendors.find((entry) => normalizeVendorShop(entry.shop) === normalizeVendorShop(owner))
      if (row && !row.requirement) row.requirement = line
    }
    if (/^Once you have\b.+\bSupply Contract\b/i.test(line)) {
      for (const row of vendors) {
        if (row.requirement?.includes('Supply Contract')) continue
        if (
          /Tailor'?s Shop|Costume Shop|Provisioner'?s Shop|Outfitter$/i.test(row.shop) &&
          row.prices.length > 0
        ) {
          row.requirement = row.requirement ? `${row.requirement} · ${line}` : line
        }
      }
    }
    if (/^Trust\s+\d+\s+with\b.+\bUntil you have\b.+\bSupply Contract\b/i.test(line)) {
      const owner = line.match(/Trust\s+\d+\s+with\s+([^·]+)/i)?.[1]?.trim().toLowerCase()
      if (owner) {
        const row = vendors.find((entry) => entry.seller.trim().toLowerCase() === owner)
        if (row) row.requirement = line
      }
    }
  }
}

function sanitizeVendorRowRequirement(row: SoldByVendorRow) {
  const text = row.requirement?.trim()
  if (!text) return
  if (/Until you (?:learn|know|have)\b/i.test(text)) return
  if (!text.includes(' · ')) return
  const sellerKey = row.seller.trim().toLowerCase()
  const shopNorm = normalizeVendorShop(row.shop)
  const parts = text
    .split(' · ')
    .map((part) => part.trim())
    .filter(Boolean)
  const kept = parts.filter((part) => {
    if (/^Until you (?:learn|know|have)\b/i.test(part)) return true
    if (/^Once you have\b.+\bSupply Contract\b/i.test(part)) return true
    if (/^Trust\s+\d+\s+with\b/i.test(part) && parts.some((p) => /^Until you (?:learn|know|have)\b/i.test(p))) {
      return true
    }
    const trust = part.match(/^Trust\s+\d+\s+with\s+(.+)$/i)
    if (trust?.[1]) {
      const who = trust[1].trim().toLowerCase()
      if (sellerKey && who === sellerKey) return true
      if (normalizeVendorShop(who) === shopNorm) return true
      return false
    }
    if (
      /Provisioner'?s Shop$/i.test(part) ||
      (/Shop$/i.test(part) && part.length > 20)
    ) {
      const partNorm = normalizeVendorShop(part)
      return partNorm === shopNorm || shopNorm.includes(partNorm) || partNorm.includes(shopNorm)
    }
    return true
  })
  row.requirement = kept.length > 0 ? kept.join(' · ') : undefined
}

function filterVendorListingRows(rows: VendorListingRow[]): VendorListingRow[] {
  return rows.filter((row) => {
    if (isBrokenStreetVendorParseRow(row)) return false
    if (isGluedPriceVendorRow(row)) return false
    if (isFragmentaryVendorShopRow(row, rows)) return false
    if (isOwnerShorthandToken(row.seller) && isNamedFarmOrApiaryOwner(row.shop)) return false
    return true
  })
}

/** For each seller, map short catalog tokens (e.g. Her General) to the stored readable shop name with a price. */
function buildSellerReadableProvisionerShop(storedPairs: VendorListingRow[]): Map<string, string> {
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

function resolveBareRoleShopLabel(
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

function storedShopTokenForSeller(seller: string, storedPairs: VendorListingRow[]): string | null {
  const sellerText = seller.trim()
  if (!sellerText) return null
  const rows = storedPairs.filter((entry) => entry.seller.trim() === sellerText && entry.shop.trim())
  const campGrocery = rows.find((entry) => /^Camp Grocery$/i.test(entry.shop.trim()))
  if (campGrocery) return campGrocery.shop.trim()
  const cattower = rows.find((entry) => /cattower shop/i.test(entry.shop.trim()))
  if (cattower) return cattower.shop.trim()
  return rows[0]?.shop.trim() ?? null
}

function canonicalProvisionerShop(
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

function rowMergeKey(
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

function collapseVendorRowsBySellerShop(
  vendors: SoldByVendorRow[],
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  storedPairs: VendorListingRow[],
  sellCopper: number | null,
  vendorQuotes: ScrapedPriceQuote[],
): SoldByVendorRow[] {
  const collapsed = new Map<string, SoldByVendorRow>()
  for (const row of vendors) {
    const shop = canonicalProvisionerShop(
      row.seller,
      row.shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    const seller = sanitizeVendorSeller(row.seller, shop)
    const key = `${seller.trim().toLowerCase()}|${normalizeVendorShop(shop)}`
    const keptPrices = row.prices.filter(
      (price) =>
        price.label !== 'Sell price' &&
        !storedPriceIsSellLeak(price.copper, sellCopper, vendorQuotes, shop, vendorShopAliases),
    )
    if (keptPrices.length === 0 && seller && vendorQuotes.length > 0) continue
    const existing = collapsed.get(key)
    if (!existing) {
      collapsed.set(key, {
        seller,
        shop,
        prices: [...keptPrices],
        requirement: row.requirement,
      })
      continue
    }
    if (!existing.seller && seller) existing.seller = seller
    if (!existing.requirement && row.requirement) existing.requirement = row.requirement
    for (const price of keptPrices) pushUniquePrice(existing, price.label, price.copper)
  }
  return [...collapsed.values()].map((row) => ({
    ...row,
    prices: preferredVendorBuyPrices(row, row.prices, vendorQuotes),
  }))
}

function vendorRowMatchesScrapedQuote(
  row: SoldByVendorRow,
  quoteLabel: string,
  copper: number,
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  storedPairs: VendorListingRow[],
): boolean {
  if (!row.prices.some((price) => price.copper === copper)) return false
  const parsed = parseShopQuoteLabel(quoteLabel)
  const rowShop = canonicalProvisionerShop(
    row.seller,
    row.shop,
    readableBySeller,
    vendorShopAliases,
    storedPairs,
  )
  if (parsed.seller && row.seller.trim() === parsed.seller) {
    return (
      normalizeVendorShop(rowShop) === normalizeVendorShop(parsed.shop) ||
      scrapedShopMatchesLabel(rowShop, quoteLabel, vendorShopAliases)
    )
  }
  if (parsed.seller && normalizeVendorShop(rowShop) === normalizeVendorShop(parsed.shop)) {
    return row.seller.trim() === parsed.seller || !row.seller.trim()
  }
  if (isNamedFarmOrApiaryOwner(parsed.seller) && row.seller.trim() === parsed.seller) return true
  return scrapedShopMatchesLabel(rowShop, quoteLabel, vendorShopAliases)
}

function ensureAllScrapedVendorQuotes(
  vendors: SoldByVendorRow[],
  vendorQuotes: ScrapedPriceQuote[],
  sellCopper: number | null,
  storedPairs: VendorListingRow[],
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  separated: string[],
): SoldByVendorRow[] {
  const rows = [...vendors]
  for (const quote of vendorQuotes) {
    const copper = toCopper(quote.value, quote.currency)
    if (rows.some((row) => vendorRowMatchesScrapedQuote(row, quote.label, copper, readableBySeller, vendorShopAliases, storedPairs))) {
      continue
    }
    const parsed = parseShopQuoteLabel(quote.label)
    let resolved =
      parsed.seller.length > 0
        ? { seller: parsed.seller, shop: parsed.shop }
        : resolveScrapedVendorRow(
            parsed.shop,
            storedPairs,
            copper,
            readableBySeller,
            vendorShopAliases,
            separated,
          )
    if (!resolved.seller) {
      const byShop = storedPairs.find(
        (entry) =>
          entry.shop.trim() &&
          scrapedShopMatchesLabel(entry.shop, quote.label, vendorShopAliases),
      )
      if (byShop?.seller.trim()) resolved = { seller: byShop.seller.trim(), shop: byShop.shop }
    }
    if (!resolved.seller && /^Cook$/i.test(resolved.shop)) {
      const ronnie =
        storedPairs.find(
          (entry) => entry.seller.trim() === 'Ronnie' && /grocery|cook$/i.test(entry.shop),
        ) ??
        storedPairs.find(
          (entry) => /grocery|cook$/i.test(entry.shop) && separated.includes(entry.seller.trim()),
        )
      if (ronnie) {
        resolved = {
          seller: ronnie.seller.trim(),
          shop: /^Cook$/i.test(ronnie.shop) ? 'Camp Grocery' : ronnie.shop,
        }
      }
    }
    if (!resolved.seller && /pet furniture shop/i.test(resolved.shop)) {
      const markan = storedPairs.find(
        (entry) => entry.seller.trim() === 'Markan' && /cattower/i.test(entry.shop),
      )
      if (markan) resolved = { seller: markan.seller.trim(), shop: markan.shop }
    }
    if (
      resolved.seller &&
      /pet furniture shop/i.test(resolved.shop) &&
      storedPairs.some((entry) => entry.seller.trim() === resolved.seller && /cattower/i.test(entry.shop))
    ) {
      const cattower = storedPairs.find(
        (entry) => entry.seller.trim() === resolved.seller && /cattower/i.test(entry.shop),
      )
      if (cattower) resolved = { seller: resolved.seller, shop: cattower.shop.trim() }
    }
    if (!resolved.seller && /smuggler/i.test(resolved.shop) && !/^smuggler$/i.test(resolved.shop)) {
      const blackMarketSeller = storedPairs.find(
        (entry) =>
          entry.seller.trim() &&
          /blackmarket$/i.test(entry.shop.trim()) &&
          scrapedShopMatchesLabel(
            expandShopLabel(entry.shop, entry.seller),
            quote.label,
            vendorShopAliases,
          ),
      )
      if (blackMarketSeller) resolved = { seller: blackMarketSeller.seller.trim(), shop: resolved.shop }
    }
    const seller =
      resolved.seller || sellerForStreetVendorFromTokens(separated, resolved.shop)
    let rawShop = resolved.shop || seller
    if (/^Cook$/i.test(rawShop) && seller) {
      const storedShop = storedShopTokenForSeller(seller, storedPairs)
      if (storedShop) rawShop = storedShop
    }
    const shop = canonicalProvisionerShop(
      seller,
      rawShop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    rows.push({
      seller: sanitizeVendorSeller(seller, shop),
      shop,
      prices: [
        {
          label: vendorPriceLabel(copper, sellCopper, shop, 'vendor'),
          copper,
        },
      ],
    })
  }
  return rows
}

function isSkippableProseLine(line: string): boolean {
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

export function collectSoldByRows(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[] = [],
  sellerReadableShops: ReadonlyMap<string, string> = new Map(),
  vendorShopAliases: ReadonlyMap<string, string> = new Map(),
  vendorFullLines: string[] = [],
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const separated = expandStoredSeparators(tokens)
  const { lines, vendors: pairedStored } = pairVendorTokens(separated)
  const fullPaired =
    vendorFullLines.length > 0 ? pairVendorTokens(vendorFullLines).vendors : []
  const mashedPairs = separated
    .map((token) => parseMashedSoldByToken(token) ?? parseMashedDuplicateSoldByToken(token))
    .filter((row): row is VendorListingRow => row != null)
  const spacedPairs = filterVendorListingRows(
    extraLines.flatMap((line) => {
      const afterRequirement = parseSellerShopAfterRequirementLine(line)
      if (isMashedSoldBySpacedLine(line)) {
        return [...parseDuplicateSellerSoldByLine(line), ...afterRequirement]
      }
      return [
        ...parseSpacedSoldByLine(line),
        ...parseDuplicateSellerSoldByLine(line),
        ...afterRequirement,
        ...parseGluedSellerShopRequirementLine(line),
      ]
    }),
  )
  const duplicateMashFromLines = extraLines
    .map((line) => parseMashedDuplicateSoldByToken(line.trim()))
    .filter((row): row is VendorListingRow => row != null)
  const storedPairs = [
    ...fullPaired,
    ...pairedStored,
    ...mashedPairs,
    ...spacedPairs,
    ...duplicateMashFromLines,
    ...pricedRowsFromDuplicateTokens(separated).filter(
      (row) =>
        !pairedStored.some(
          (existing) =>
            existing.seller === row.seller &&
            existing.priceText === row.priceText &&
            normalizeVendorShop(expandShopLabel(existing.shop, existing.seller)) ===
              normalizeVendorShop(row.shop),
        ),
    ),
  ]
  const trustByOwner = new Map<string, string>()
  for (let index = 0; index < lines.length; index++) {
    const trimmed = lines[index]?.trim() ?? ''
  const nextTrimmed = lines[index + 1]?.trim() ?? ''
    if (
      /^Trust\s+\d+\s+with\b/i.test(trimmed) &&
      (/^Until you (?:learn|know|have)\b/i.test(nextTrimmed) || /^After\b/i.test(nextTrimmed))
    ) {
      const who = trimmed.match(/Trust\s+\d+\s+with\s+(.+)$/i)?.[1]?.trim().toLowerCase()
      if (who) trustByOwner.set(who, `${trimmed} · ${nextTrimmed}`)
      index += 1
      continue
    }
    const combinedTrustUntil =
      /Trust\s+\d+\s+with\b/i.test(trimmed) && /Until you (?:learn|know|have)\b/i.test(trimmed)
    if (combinedTrustUntil) {
      const who = trimmed.match(/Trust\s+\d+\s+with\s+([^·]+)/i)?.[1]?.trim().toLowerCase()
      if (who) trustByOwner.set(who, trimmed)
      continue
    }
    const parts = trimmed.includes(' · ') ? trimmed.split(' · ').map((part) => part.trim()) : [trimmed]
    for (const part of parts) {
      const trust = part.match(/^Trust\s+(\d+)\s+with\s+(.+)$/i)
      if (trust?.[2]) trustByOwner.set(trust[2].trim().toLowerCase(), part)
    }
  }
  let proseLines = lines.filter((line) => !isSkippableProseLine(line))
  const orphanPriceCoppers = proseLines
    .map((line) => bareStoredPriceToCopper(line.trim()))
    .filter((copper): copper is number => copper != null)

  const sellFromScraped = scrapedQuotes.filter((quote) => quote.kind === 'sell')
  let sellCopper: number | null = null
  if (sellFromScraped.length > 0) {
    const values = sellFromScraped.map((quote) => toCopper(quote.value, quote.currency))
    if (values.every((value) => value === values[0])) sellCopper = values[0] ?? null
  }
  if (sellCopper == null && knownSellCopper != null) sellCopper = knownSellCopper

  const vendorQuotes = scrapedQuotes.filter((quote) => quote.kind === 'vendor')
  const readableProvisionerShop = buildSellerReadableProvisionerShop(storedPairs)
  const readableBySeller = new Map<string, string>(readableProvisionerShop)
  for (const [seller, shop] of sellerReadableShops) {
    const existing = readableBySeller.get(seller)
    if (!existing || shop.length > existing.length) readableBySeller.set(seller, shop)
  }
  const fullCatalogLines =
    vendorFullLines.length > 0 ? pairVendorTokens(vendorFullLines).lines : []
  const catalogLinePool = [...lines, ...extraLines, ...fullCatalogLines]
  const globalAfterRequirement = catalogLinePool.find((line) => /^After\b/i.test(line.trim()))?.trim()
  const globalOnceYouKnow = catalogLinePool.find((line) => /^Once you know\b/i.test(line.trim()))?.trim()
  const requirementFromFullPairs = fullPaired
    .map((row) => row.requirement?.trim())
    .find((requirement) => requirement && /^After\b.+\bUntil\b/i.test(requirement))
  const globalVendorWindow =
    catalogLinePool.find((line) => /^After\b.+\bUntil\b/i.test(line.trim()))?.trim() ??
    vendorFullLines.find((line) => /^After\b.+\bUntil\b/i.test(line.trim()))?.trim() ??
    requirementFromFullPairs ??
    (() => {
      const after = catalogLinePool.find((line) => /^After\b/i.test(line.trim()))
      const until = catalogLinePool.find((line) => /^Until\b/i.test(line.trim()))
      if (after && until) return `${after.trim()} · ${until.trim()}`
      return until?.trim() ?? null
    })()
  const requirementBySeller = new Map<string, string>()
  for (const stored of pairedStored) {
    if (stored.priceText || !stored.seller.trim()) continue
    const shopLabel = canonicalProvisionerShop(
      stored.seller,
      stored.shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    if (!/Outfitter$/i.test(shopLabel)) continue
    if (globalAfterRequirement) requirementBySeller.set(stored.seller.trim(), globalAfterRequirement)
  }
  for (const line of catalogLinePool) {
    const trimmed = line.trim()
    if (/^Trust\s+\d+\s+with\b.+\b(?:Until you|After)\b/i.test(trimmed)) {
      const who = trimmed.match(/Trust\s+\d+\s+with\s+([^·]+)/i)?.[1]?.trim().toLowerCase()
      if (who) trustByOwner.set(who, trimmed)
    }
  }
  const attachedRequirements = new Set<string>()
  if (globalAfterRequirement) attachedRequirements.add(globalAfterRequirement)
  if (globalOnceYouKnow) attachedRequirements.add(globalOnceYouKnow)
  if (globalVendorWindow) attachedRequirements.add(globalVendorWindow)
  for (const req of requirementBySeller.values()) attachedRequirements.add(req)
  for (const req of trustByOwner.values()) attachedRequirements.add(req)
  for (const line of catalogLinePool) {
    const trimmed = line.trim()
    if (/^Once you have\b.+\bSupply Contract\b/i.test(trimmed)) attachedRequirements.add(trimmed)
    if (/^Trust\s+\d+\s+with\b.+\bUntil you have\b.+\bSupply Contract\b/i.test(trimmed)) {
      attachedRequirements.add(trimmed)
    }
  }
  for (const line of catalogLinePool) {
    const trimmed = line.trim()
    if (
      /^Until you have\b.+\bSupply Contract\b/i.test(trimmed) &&
      ![...trustByOwner.values()].some((req) => req.includes(trimmed))
    ) {
      attachedRequirements.add(trimmed)
    }
  }
  for (let index = 0; index < separated.length; index++) {
    const trimmed = separated[index]?.trim() ?? ''
    const nextTrimmed = separated[index + 1]?.trim() ?? ''
    if (
      /^Trust\s+\d+\s+with\b/i.test(trimmed) &&
      (/^Until you (?:learn|know|have)\b/i.test(nextTrimmed) || /^After\b/i.test(nextTrimmed))
    ) {
      const who = trimmed.match(/Trust\s+\d+\s+with\s+(.+)$/i)?.[1]?.trim().toLowerCase()
      if (who && !trustByOwner.has(who)) trustByOwner.set(who, `${trimmed} · ${nextTrimmed}`)
      index += 1
    }
  }
  const isDetachedShopProse = (line: string) => {
    const text = line.trim()
    if (!/Craftsman|Tailor$|Accessory$|Barber$|Lapidarist$/i.test(text)) return false
    const expanded = expandShopLabel(text, text)
    return vendorQuotes.some(
      (quote) =>
        quote.kind === 'vendor' && scrapedShopMatchesLabel(expanded, quote.label, vendorShopAliases),
    )
  }
  proseLines = lines.filter((line) => {
    const trimmed = line.trim()
    if (attachedRequirements.has(trimmed)) return false
    if (isDetachedShopProse(line)) return false
    return !isSkippableProseLine(line)
  })
  const byShop = new Map<string, SoldByVendorRow>()

  const upsertVendorRow = (
    seller: string,
    shop: string,
    copper: number,
    requirement?: string,
  ) => {
    seller = sanitizeVendorSeller(seller, shop)
    const displayShop = canonicalProvisionerShop(
      seller,
      shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    if (storedPriceIsSellLeak(copper, sellCopper, vendorQuotes, displayShop, vendorShopAliases)) return
    const key = rowMergeKey(seller, shop, copper, readableBySeller, vendorShopAliases, storedPairs)
    const row = byShop.get(key) ?? { seller, shop: displayShop, prices: [] }
    if (seller && !row.seller) row.seller = seller
    row.shop = displayShop
    if (requirement?.trim() && !row.requirement) row.requirement = requirement.trim()
    const label = vendorPriceLabel(copper, sellCopper, displayShop, 'vendor')
    pushUniquePrice(row, label, copper)
    byShop.set(key, row)
  }

  for (const quote of vendorQuotes) {
    const parsed = parseShopQuoteLabel(quote.label)
    const copper = toCopper(quote.value, quote.currency)
    let resolved =
      parsed.seller.length > 0
        ? { seller: parsed.seller, shop: parsed.shop }
        : resolveScrapedVendorRow(
            parsed.shop,
            storedPairs,
            copper,
            readableBySeller,
            vendorShopAliases,
            separated,
          )
    if (
      resolved.seller &&
      normalizeVendorShop(resolved.shop) === normalizeVendorShop(parsed.shop || quote.label)
    ) {
      const matched = storedPairs.find((entry) => entry.seller.trim() === resolved.seller)
      if (
        matched &&
        skipCatalogShopRoleSellerForScrapedRow(
          resolved.seller,
          matched.shop,
          resolved.shop,
          vendorQuotes,
          vendorShopAliases,
        )
      ) {
        resolved = { seller: '', shop: resolved.shop }
      }
    }
    if (/^Cook$/i.test(resolved.shop)) {
      const greymaneCook = storedPairs.find(
        (entry) =>
          entry.seller.trim() === 'Ronnie' && /Greymane Castle Cook/i.test(entry.shop),
      )
      if (greymaneCook) {
        resolved = {
          seller: greymaneCook.seller.trim() || 'Ronnie',
          shop: greymaneCook.shop,
        }
      } else {
        const ronnie =
          storedPairs.find(
            (entry) => entry.seller.trim() === 'Ronnie' && /grocery|cook$/i.test(entry.shop),
          ) ?? storedPairs.find((entry) => /camp grocery/i.test(entry.shop))
        if (ronnie) {
          resolved = {
            seller: ronnie.seller.trim() || 'Ronnie',
            shop: /camp grocery/i.test(ronnie.shop) ? ronnie.shop : 'Camp Grocery',
          }
        }
      }
    }
    let seller =
      resolved.seller || sellerForStreetVendorFromTokens(separated, resolved.shop)
    let shop = resolved.shop
    if (/^Cook$/i.test(shop) && seller) {
      const storedShop = storedShopTokenForSeller(seller, storedPairs)
      if (storedShop) shop = storedShop
    }
    const displayForQuote = canonicalProvisionerShop(
      seller,
      shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    if (
      seller &&
      vendorQuotes.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry !== quote &&
          normalizeVendorShop(entry.label) === normalizeVendorShop(quote.label),
      ) === false &&
      normalizeVendorShop(quote.label) === normalizeVendorShop(displayForQuote) &&
      storedPairs.some(
        (entry) =>
          entry.seller.trim() === seller &&
          isShortGeneralShop(entry.shop.trim()),
      )
    ) {
      seller = ''
    }
    upsertVendorRow(seller, shop, copper)
  }

  for (const stored of storedPairs) {
    const seller = stored.seller.trim()
    const shop = expandShopLabel(stored.shop, seller)
    const copper = stored.priceText ? soldByCatalogTokenToCopper(stored.priceText, sellCopper) : null
    const canonicalShop = canonicalProvisionerShop(
      seller,
      shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    const key =
      copper != null
        ? rowMergeKey(seller, shop, copper, readableBySeller, vendorShopAliases, storedPairs)
        : normalizeVendorShop(canonicalShop)
    if (byShop.has(key)) {
      const existing = byShop.get(key)
      if (existing && seller && !existing.seller.trim()) existing.seller = seller
      continue
    }
    if (stored.priceText) {
      let pricedCopper = soldByCatalogTokenToCopper(stored.priceText, sellCopper)
      if (pricedCopper == null) continue
      const cookQuote = vendorQuotes.find(
        (quote) => quote.kind === 'vendor' && /^Cook$/i.test(quote.label.trim()),
      )
      if (
        cookQuote &&
        seller === 'Ronnie' &&
        !/Greymane Castle Cook/i.test(shop) &&
        (/^Cook$/i.test(stored.shop.trim()) || /camp grocery/i.test(shop))
      ) {
        pricedCopper = toCopper(cookQuote.value, cookQuote.currency)
      }
      if (isShortGeneralShop(shop) && seller && readableBySeller.has(seller)) continue
      if (vendorQuotes.length > 0 && scrapedVendorQuoteForShop(canonicalShop, vendorQuotes, vendorShopAliases)) {
        continue
      }
      upsertVendorRow(seller, shop, pricedCopper, stored.requirement)
      continue
    }
    if (vendorQuotes.length > 0) {
      if (seller && /blackmarket$/i.test(stored.shop.trim())) {
        const matchQuote = vendorQuotes.find(
          (quote) =>
            quote.kind === 'vendor' &&
            scrapedShopMatchesLabel(
              canonicalShop,
              quote.label,
              vendorShopAliases,
            ),
        )
        if (matchQuote) {
          upsertVendorRow(
            seller,
            stored.shop,
            toCopper(matchQuote.value, matchQuote.currency),
            stored.requirement,
          )
        }
      }
      if (!stored.priceText && (seller || shop)) {
        const listingKey = normalizeVendorShop(canonicalShop)
        const existingListing = [...byShop.values()].find(
          (row) =>
            row.seller.trim().toLowerCase() === seller.toLowerCase() &&
            normalizeVendorShop(row.shop) === listingKey,
        )
        if (!existingListing) {
          byShop.set(`${listingKey}|${seller.toLowerCase()}|listing`, {
            seller,
            shop: canonicalShop,
            prices: [],
            requirement: stored.requirement,
          })
        }
      }
      continue
    }
    if (!seller && !stored.priceText) continue
    byShop.set(key, {
      seller,
      shop: canonicalProvisionerShop(seller, shop, readableBySeller, vendorShopAliases, storedPairs),
      prices: [],
    })
  }

  if (vendorQuotes.length === 0 && orphanPriceCoppers.length > 0) {
    let priceIndex = 0
    for (const stored of storedPairs) {
      if (stored.priceText) continue
      const copper = orphanPriceCoppers[priceIndex]
      if (copper == null) break
      upsertVendorRow(stored.seller, expandShopLabel(stored.shop, stored.seller), copper)
      priceIndex += 1
    }
  }

  let vendors = [...byShop.values()]
  applyStoredRequirementsToVendors(storedPairs, vendors, readableBySeller, vendorShopAliases)

  const mergeDuplicateShops = () => {
    const merged = new Map<string, SoldByVendorRow>()
    for (const row of vendors) {
      const copper = row.prices[0]?.copper ?? null
      const shopKey = normalizeVendorShop(
        canonicalProvisionerShop(row.seller, row.shop, readableBySeller, vendorShopAliases, storedPairs),
      )
      const rowIdentity = (row.seller.trim() || shopKey).toLowerCase()
      const mergeKey = `${rowIdentity}|${shopKey}|${copper ?? 'noprice'}`
      const existing = merged.get(mergeKey)
      if (!existing) {
        merged.set(mergeKey, { ...row, prices: [...row.prices] })
        continue
      }
      if (!existing.seller && row.seller) existing.seller = row.seller
      if (row.requirement?.trim()) {
        if (!existing.requirement) existing.requirement = row.requirement.trim()
        else if (row.requirement.length > existing.requirement.length) {
          existing.requirement = row.requirement.trim()
        }
      }
      for (const price of row.prices) pushUniquePrice(existing, price.label, price.copper)
    }
    vendors = [...merged.values()]
  }
  mergeDuplicateShops()
  for (const stored of storedPairs) {
    const seller = stored.seller.trim()
    if (!seller) continue
    const shop = canonicalProvisionerShop(
      seller,
      expandShopLabel(stored.shop, seller),
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    const key = normalizeVendorShop(shop)
    const copper = stored.priceText ? bareStoredPriceToCopper(stored.priceText) : null
    const row =
      vendors.find(
        (entry) =>
          normalizeVendorShop(entry.shop) === key &&
          (copper == null || entry.prices.some((price) => price.copper === copper)),
      ) ?? vendors.find((entry) => normalizeVendorShop(entry.shop) === key)
    if (row && !row.seller) {
      if (
        !skipCatalogShopRoleSellerForScrapedRow(
          seller,
          stored.shop,
          row.shop,
          vendorQuotes,
          vendorShopAliases,
        )
      ) {
        row.seller = seller
      }
    }
  }

  const attachSellerForShop = (row: SoldByVendorRow) => {
    if (row.seller.trim()) return
    const copper = row.prices[0]?.copper ?? null
    const fromCatalog = catalogShopRoleSellerForShop(row.shop, storedPairs, vendorShopAliases)
    if (fromCatalog) {
      const storedContext = storedPairs.find(
        (entry) => entry.seller.trim() === fromCatalog && isCatalogShopRoleSeller(entry.seller),
      )
      if (
        storedContext &&
        skipCatalogShopRoleSellerForScrapedRow(
          fromCatalog,
          storedContext.shop,
          row.shop,
          vendorQuotes,
          vendorShopAliases,
        )
      ) {
        return
      }
      row.seller = fromCatalog
      return
    }
    const seller = sellerForShop(row.shop, storedPairs, copper, vendorShopAliases)
    if (seller) {
      const storedContext =
        storedPairs.find((entry) => entry.seller.trim() === seller) ??
        pairedStored.find((entry) => entry.seller.trim() === seller)
      if (
        !storedContext ||
        !skipCatalogShopRoleSellerForScrapedRow(
          seller,
          storedContext.shop,
          row.shop,
          vendorQuotes,
          vendorShopAliases,
        )
      ) {
        row.seller = seller
      }
    } else {
      const fromIndex = sellerForReadableShop(row.shop, sellerReadableShops)
      if (fromIndex) {
        const storedContext =
          storedPairs.find((entry) => entry.seller.trim() === fromIndex) ??
          pairedStored.find((entry) => entry.seller.trim() === fromIndex)
        if (
          !storedContext ||
          !skipCatalogShopRoleSellerForScrapedRow(
            fromIndex,
            storedContext.shop,
            row.shop,
            vendorQuotes,
            vendorShopAliases,
          )
        ) {
          row.seller = fromIndex
        }
      }
    }
  }

  for (const row of vendors) attachSellerForShop(row)

  const provisionerQuote = vendorQuotes.find((quote) => /Provisioner'?s Shop/i.test(quote.label))
  const provisionerCopper =
    provisionerQuote != null ? toCopper(provisionerQuote.value, provisionerQuote.currency) : null
  for (const stored of pairedStored) {
    const seller = stored.seller.trim()
    if (!seller || stored.priceText) continue
    const displayShop = canonicalProvisionerShop(
      seller,
      stored.shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    const row = vendors.find(
      (entry) => normalizeVendorShop(entry.shop) === normalizeVendorShop(displayShop),
    )
    if (row && !row.seller.trim()) row.seller = seller
  }

  for (const stored of pairedStored) {
    const seller = stored.seller.trim()
    if (!seller || stored.priceText) continue
    if (!isShortGeneralShop(stored.shop.trim())) continue
    const readable = readableBySeller.get(seller)
    if (!readable) continue
    const existing = vendors.find((row) => row.seller.trim() === seller)
    if (existing) {
      if (isShortGeneralShop(existing.shop)) existing.shop = readable
      continue
    }
    if (provisionerCopper == null) continue
    upsertVendorRow(seller, readable, provisionerCopper)
  }
  vendors = [...byShop.values()]
  mergeDuplicateShops()
  applyStoredRequirementsToVendors(storedPairs, vendors, readableBySeller, vendorShopAliases)
  attachRequirementsFromCatalogLines(lines, vendors, readableBySeller, vendorShopAliases)
  attachRequirementsFromCatalogLines(extraLines, vendors, readableBySeller, vendorShopAliases)
  attachRequirementsFromCatalogLines(fullCatalogLines, vendors, readableBySeller, vendorShopAliases)

  const attachSellersFromStoredCatalog = () => {
    for (const stored of storedPairs) {
      const seller = stored.seller.trim()
      if (!seller) continue
      const shop = canonicalProvisionerShop(
        seller,
        expandShopLabel(stored.shop, seller),
        readableBySeller,
        vendorShopAliases,
        storedPairs,
      )
      const key = normalizeVendorShop(shop)
      const copper = stored.priceText ? bareStoredPriceToCopper(stored.priceText) : null
      const row =
        vendors.find(
          (entry) =>
            normalizeVendorShop(entry.shop) === key &&
            (copper == null || entry.prices.some((price) => price.copper === copper)),
        ) ?? vendors.find((entry) => normalizeVendorShop(entry.shop) === key)
      if (
        row &&
        !row.seller &&
        !skipCatalogShopRoleSellerForScrapedRow(
          seller,
          stored.shop,
          row.shop,
          vendorQuotes,
          vendorShopAliases,
        )
      ) {
        row.seller = seller
      }
    }
    for (const stored of pairedStored) {
      const seller = stored.seller.trim()
      if (!seller || stored.priceText) continue
      const displayShop = canonicalProvisionerShop(
        seller,
        stored.shop,
        readableBySeller,
        vendorShopAliases,
        storedPairs,
      )
      const row = vendors.find(
        (entry) => normalizeVendorShop(entry.shop) === normalizeVendorShop(displayShop),
      )
      if (
        row &&
        !row.seller.trim() &&
        !skipCatalogShopRoleSellerForScrapedRow(
          seller,
          stored.shop,
          row.shop,
          vendorQuotes,
          vendorShopAliases,
        )
      ) {
        row.seller = seller
      }
    }
    for (const row of vendors) attachSellerForShop(row)
  }
  attachSellersFromStoredCatalog()
  for (const row of vendors) {
    const fromCatalog = catalogShopRoleSellerForShop(row.shop, storedPairs, vendorShopAliases)
    if (!fromCatalog || row.seller.trim() === fromCatalog) continue
    const storedContext =
      storedPairs.find((entry) => entry.seller.trim() === fromCatalog) ??
      pairedStored.find((entry) => entry.seller.trim() === fromCatalog)
    if (!storedContext) continue
    if (
      skipCatalogShopRoleSellerForScrapedRow(
        fromCatalog,
        storedContext.shop,
        row.shop,
        vendorQuotes,
        vendorShopAliases,
      )
    ) {
      continue
    }
    row.seller = fromCatalog
  }
  for (const row of vendors) {
    if (row.seller.trim() === 'Street Vendor' && /Street Vendor #/i.test(row.shop)) {
      const who = sellerForStreetVendorFromTokens(separated, row.shop)
      if (who) row.seller = who
    }
  }

  vendors = vendors.filter((row) => {
    if (!isShortGeneralShop(row.shop)) return true
    if (row.seller.trim() && row.shop.trim()) return true
    return false
  })
  const learnGate =
    catalogLinePool.find((line) => /^Only at .+Until you (?:learn|know)\b/i.test(line.trim()))?.trim() ??
    fullPaired
      .map((row) => row.requirement?.trim())
      .find((requirement) => requirement && /Until you (?:learn|know)\b/i.test(requirement)) ??
    catalogLinePool.find((line) => /^Until you (?:learn|know)\b/i.test(line.trim()))?.trim()

  for (const row of vendors) {
    row.seller = sanitizeVendorSeller(row.seller, row.shop)
    const req =
      requirementBySeller.get(row.seller.trim()) ??
      trustByOwner.get(row.seller.trim().toLowerCase()) ??
      trustByOwner.get(row.shop.trim().toLowerCase())
    if (req) row.requirement = req
    else if (learnGate && !row.requirement && /Furniture Shop/i.test(row.shop)) {
      row.requirement = learnGate
    } else if (globalOnceYouKnow && /^Dalt$/i.test(row.seller.trim()) && /Barber Shop/i.test(row.shop)) {
      row.requirement = globalOnceYouKnow
    } else if (
      globalAfterRequirement &&
      globalAfterRequirement.includes('Greymanes Reunited') &&
      (/Provisioner'?s Shop$/i.test(row.shop) ||
        /Camp Consumables$/i.test(row.shop) ||
        /Farmhouse Provisioner'?s Shop$/i.test(row.shop))
    ) {
      row.requirement = globalAfterRequirement
    }
  }

  const listedSellers = new Set(
    vendors.map((row) => row.seller.trim().toLowerCase()).filter(Boolean),
  )
  for (const stored of pairedStored) {
    const rawSeller = stored.seller.trim()
    if (!rawSeller || stored.priceText || listedSellers.has(rawSeller.toLowerCase())) continue
    const shop = canonicalProvisionerShop(
        rawSeller,
        expandShopLabel(stored.shop, rawSeller),
        readableBySeller,
        vendorShopAliases,
        storedPairs,
      )
    const seller = sanitizeVendorSeller(rawSeller, shop)
    vendors.push({
      seller,
      shop: canonicalProvisionerShop(
        seller,
        expandShopLabel(stored.shop, seller),
        readableBySeller,
        vendorShopAliases,
        storedPairs,
      ),
      prices: [],
      requirement: stored.requirement,
    })
    listedSellers.add(seller.toLowerCase())
  }

  const collapsed = new Map<string, SoldByVendorRow>()
  for (const row of vendors) {
    const shop = canonicalProvisionerShop(
      row.seller,
      row.shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    const key = `${row.seller.trim().toLowerCase()}|${normalizeVendorShop(shop)}`
  const keptPrices = row.prices.filter(
      (price) =>
        price.label !== 'Sell price' &&
        !storedPriceIsSellLeak(price.copper, sellCopper, vendorQuotes, shop, vendorShopAliases),
    )
    const storedListingOnlySeller =
      keptPrices.length === 0 &&
      !row.shop.trim() &&
      row.seller.trim() &&
      (isOwnerShorthandToken(row.seller) || isNamedFarmOrApiaryOwner(row.seller))
    if (
      keptPrices.length === 0 &&
      row.seller.trim() &&
      vendorQuotes.length > 0 &&
      !row.requirement?.trim() &&
      !storedListingOnlySeller
    ) {
      continue
    }
    const bestPrice =
      keptPrices.length > 0
        ? preferredVendorBuyPrices(
            { seller: row.seller, shop, prices: keptPrices },
            keptPrices,
            vendorQuotes,
          )
        : keptPrices
    const existing = collapsed.get(key)
    if (!existing) {
      collapsed.set(key, { seller: row.seller, shop, prices: [...bestPrice], requirement: row.requirement })
      continue
    }
    if (!existing.seller && row.seller) existing.seller = row.seller
    if (!existing.requirement && row.requirement) existing.requirement = row.requirement
    for (const price of bestPrice) pushUniquePrice(existing, price.label, price.copper)
  }
  vendors = [...collapsed.values()]
  vendors = ensureAllScrapedVendorQuotes(
    vendors,
    vendorQuotes,
    sellCopper,
    storedPairs,
    readableBySeller,
    vendorShopAliases,
    separated,
  )

  vendors = collapseVendorRowsBySellerShop(
    vendors,
    readableBySeller,
    vendorShopAliases,
    storedPairs,
    sellCopper,
    vendorQuotes,
  )
  applyStoredRequirementsToVendors(storedPairs, vendors, readableBySeller, vendorShopAliases)
  applyStoredRequirementsToVendors(fullPaired, vendors, readableBySeller, vendorShopAliases)
  attachRequirementsFromCatalogLines(fullCatalogLines, vendors, readableBySeller, vendorShopAliases)

  if (globalVendorWindow) {
    const bagUntilOnly = /^Until your bag is fully expanded$/i.test(globalVendorWindow.trim())
    for (const row of vendors) {
      if (row.requirement?.trim()) continue
      if (bagUntilOnly) continue
      if (/Street Vendor #/i.test(row.shop)) row.requirement = globalVendorWindow
      else if (/Stargazers' Tavern/i.test(row.shop) && row.seller.trim()) {
        row.requirement = globalVendorWindow
      } else if (/House Grace Tavern/i.test(row.shop)) row.requirement = globalVendorWindow
    }
  }

  for (const row of vendors) {
    const apiaryGate = catalogLinePool.find((line) =>
      /Available after completing the quest Pollengarth Apiary/i.test(line),
    )?.trim()
    if (
      apiaryGate &&
      row.seller.trim().toLowerCase() === 'agnes' &&
      /House Grace Tavern/i.test(row.shop) &&
      !row.requirement?.includes('Pollengarth')
    ) {
      row.requirement = row.requirement
        ? `${row.requirement} · ${apiaryGate}`
        : apiaryGate
    }
  }
  vendors = vendors
    .map((row) => ({
      ...row,
      prices: row.prices.filter((price) => price.label !== 'Sell price'),
    }))
    .filter((row) => {
      if (row.prices.length > 0) return true
      if (row.requirement?.trim()) return true
      if (row.seller.trim().length > 0 && row.shop.trim().length > 0) return true
      if (vendorQuotes.length > 0) return row.seller.trim().length > 0 && /Owner$/i.test(row.seller)
      return row.seller.trim().length > 0 || row.shop.trim().length > 0
    })
  for (const stored of pairedStored) {
    const seller = stored.seller.trim()
    if (!seller || stored.priceText) continue
    const displayShop = canonicalProvisionerShop(
      seller,
      stored.shop,
      readableBySeller,
      vendorShopAliases,
      storedPairs,
    )
    const row = vendors.find(
      (entry) => normalizeVendorShop(entry.shop) === normalizeVendorShop(displayShop),
    )
    if (row && !row.seller.trim()) row.seller = sanitizeVendorSeller(seller, row.shop)
  }

  for (const row of vendors) {
    row.seller = sanitizeVendorSeller(row.seller, row.shop)
    row.shop = sanitizeVendorShopLabel(row.shop)
    const display = normalizeSellerShop(row.seller, row.shop)
    row.seller = display.seller
    row.shop = display.shop
  }

  const coveredShops = new Set(
    vendors.flatMap((row) => {
      const keys = [normalizeVendorShop(row.shop)]
      if (row.seller) keys.push(normalizeVendorShop(row.seller))
      return keys
    }),
  )
  const filteredProse = proseLines.filter((line) => {
    const trimmed = line.trim()
    if (/^Cook$/i.test(trimmed) && vendors.some((row) => /Cook$/i.test(row.shop))) return false
    if (coveredShops.has(normalizeVendorShop(trimmed))) return false
    if (
      /Provisioner'?s Shop$/i.test(trimmed) &&
      vendors.some((row) => normalizeVendorShop(row.shop) === normalizeVendorShop(trimmed))
    ) {
      return false
    }
    if (
      /Shop$/i.test(trimmed) &&
      bareStoredPriceToCopper(trimmed) == null &&
      !vendors.some((row) => normalizeVendorShop(row.shop) === normalizeVendorShop(trimmed))
    ) {
      return false
    }
    if (parseMashedSoldByToken(trimmed)) return false
    const atMatch = trimmed.match(/^(.+?)\s+at\s+(.+)$/i)
    if (atMatch?.[2]) {
      const shopKey = normalizeVendorShop(atMatch[2].trim())
      if (coveredShops.has(shopKey)) return false
    }
    const expanded = expandShopLabel(trimmed, trimmed)
    if (expanded !== trimmed && coveredShops.has(normalizeVendorShop(expanded))) return false
    for (const row of vendors) {
      if (row.seller && trimmed.toLowerCase() === row.seller.trim().toLowerCase()) return false
    }
    if (/street vendor$/i.test(trimmed) && vendors.length > 0) return false
    return true
  })

  vendors = vendors.filter((row) => {
    if (/\bTavern\s+\d+/i.test(row.shop.trim())) return false
    if (isGluedPriceVendorRow({ seller: row.seller, shop: row.shop })) return false
    if (
      isFragmentaryVendorShopRow(
        { seller: row.seller, shop: row.shop, priceText: String(row.prices[0]?.copper ?? '') },
        vendors.map((entry) => ({
          seller: entry.seller,
          shop: entry.shop,
          priceText: String(entry.prices[0]?.copper ?? ''),
        })),
      )
    ) {
      return false
    }
    if (row.seller.trim() === 'Street') return false
    if (isBrokenStreetVendorParseRow({ seller: row.seller, shop: row.shop })) return false
    const seller = row.seller.trim()
    if (!seller || row.shop.trim()) return true
  if (/Fishing Dock Vendor$/i.test(seller)) {
      return !vendors.some(
        (other) =>
          other !== row &&
          other.shop.trim() === expandShopLabel(seller, seller) &&
          other.seller.trim() !== seller,
      )
    }
    return true
  })

  vendors = vendors.filter((row) => {
    if (
      !row.seller.trim() &&
      (row.shop.trim() === 'Del Tavern' || row.shop.trim() === 'Pai Tavern')
    ) {
      return !vendors.some(
        (other) =>
          other !== row &&
          other.shop.trim() === row.shop.trim() &&
          other.seller.trim().length > 0,
      )
    }
    if (/^Every$/i.test(row.seller.trim()) || /seller stocks it:/i.test(row.shop)) return false
    if (/^Until your bag is fully expanded$/i.test(row.shop.trim())) return false
    if (/^Greymane Castle Cook$/i.test(row.shop.trim()) && !row.seller.trim()) {
      const copper = row.prices[0]?.copper
      return !vendors.some(
        (other) =>
          other !== row &&
          other.seller.trim() === 'Ronnie' &&
          other.prices[0]?.copper === copper,
      )
    }
    if (row.shop.trim() === 'Cook' && !row.seller.trim()) {
      return !vendors.some(
        (other) =>
          other !== row &&
          (other.seller.trim() === 'Ronnie' ||
            (other.seller.trim().length > 0 && /Cook$/i.test(other.shop.trim()))),
      )
    }
    return true
  })

  vendors = vendors.filter((row) => {
    if (!row.seller.trim() && /^blackmarket$/i.test(row.shop.trim())) return false
    if (
      row.shop.trim() === 'Cook' &&
      !row.seller.trim() &&
      (separated.includes('Ronnie') || vendors.some((other) => other.seller.trim() === 'Ronnie'))
    ) {
      return false
    }
    return true
  })

  vendors = vendors.filter((row, _index, all) => {
    const bare = row.shop.trim()
    if (bare !== 'Cook' && bare !== 'Smuggler' && bare !== 'Tavern') return true
    const copper = row.prices[0]?.copper
    return !all.some(
      (other) =>
        other !== row &&
        other.prices[0]?.copper === copper &&
        other.shop.trim() !== bare &&
        new RegExp(`${bare}$`, 'i').test(other.shop.trim()),
    )
  })

  for (const row of vendors) sanitizeVendorRowRequirement(row)

  for (const row of vendors) {
    if (row.seller.trim()) continue
    if (/^Greymane Castle Cook$/i.test(row.shop.trim())) {
      const ronnieListed = separated.includes('Ronnie') || storedPairs.some((p) => p.seller.trim() === 'Ronnie')
      if (ronnieListed) row.seller = 'Ronnie'
    }
  }

  vendors = vendors
    .map((row) => collapseDuplicateBuyPrices(row))
    .map((row) => {
      const shop = ronnieGreymaneCookShop(row.seller, row.shop, storedPairs, separated)
      const display = normalizeSellerShop(row.seller, shop)
      return {
        ...row,
        seller: display.seller,
        shop: display.shop,
        prices: sortPrices(row.prices),
      }
    })
    .filter((row, _index, all) => {
      if (row.seller.trim() !== 'Ronnie' || !/camp grocery/i.test(row.shop)) return true
      return !all.some(
        (other) =>
          other !== row &&
          other.seller.trim() === 'Ronnie' &&
          /Greymane Castle Cook/i.test(other.shop) &&
          other.prices[0]?.copper === row.prices[0]?.copper,
      )
    })
    .sort((a, b) => {
      const aShop = a.shop || a.seller
      const bShop = b.shop || b.seller
      return aShop.localeCompare(bShop)
    })

  const showAllVendors = catalogLinePool.find((line) => /^Show all (\d+) vendors$/i.test(line.trim()))
  const showAllCount = showAllVendors
    ? Number(showAllVendors.trim().match(/^Show all (\d+) vendors$/i)?.[1] ?? 0)
    : 0

  const splitProse = filteredProse.flatMap((line) => {
    if (!line.includes(' · ')) return [line]
    if (isQuestRequirementProse(line.trim())) return [line]
    return line
      .split(' · ')
      .map((part) => part.trim())
      .filter(Boolean)
  })
  const requirementFragments = new Set<string>()
  for (const row of vendors) {
    if (!row.requirement) continue
    for (const part of row.requirement.split(' · ').map((part) => part.trim()).filter(Boolean)) {
      requirementFragments.add(part)
    }
  }
  const displayProse = splitProse.filter((line) => {
    const trimmed = line.trim()
    if (/^Every seller stocks it:$/i.test(trimmed)) {
      if (separated.some((token) => String(token).trim() === 'Every seller stocks it:')) return true
      if (showAllCount < 20 && separated.length < 40) return false
    }
    if (bareStoredPriceToCopper(trimmed) != null) return false
    if (learnGate && (trimmed === learnGate || trimmed === learnGate.split(' · ')[0]?.trim()))
      return false
    if (globalAfterRequirement && trimmed === globalAfterRequirement) return false
    if ([...requirementBySeller.values()].some((req) => req === trimmed)) return false
    if (requirementFragments.has(trimmed)) return false
    if (vendors.some((row) => row.requirement?.trim() === trimmed)) return false
    if (vendors.some((row) => row.requirement?.includes(trimmed) && trimmed.length > 12)) return false
    if (/Trust\s+\d+\s+with\b/i.test(trimmed) && /Until you (?:learn|know)\b/i.test(trimmed)) return false
    if (isOwnerShorthandToken(trimmed)) return false
    if (/^Mirage Merchant$/i.test(trimmed)) return false
    if (/^(South|North|Desert)\s*\d+\s*StreetVendor$/i.test(trimmed)) return false
    return true
  })

  vendors = vendors.filter((row, _index, all) => {
    if (row.seller.trim()) return true
    const shop = row.shop.trim()
    if (shop === 'Del Tavern' || shop === 'Pai Tavern') {
      return !all.some((other) => other.seller.trim() && other.shop.trim() === shop)
    }
    return true
  })

  const preservedCatalogProse = catalogLinePool.filter((line) => {
    const trimmed = line.trim()
    if (/^Until your bag is fully expanded$/i.test(trimmed)) {
      return showAllCount >= 20
    }
    if (/^Every seller stocks it:$/i.test(trimmed)) {
      return showAllCount >= 20
    }
    return false
  })
  const preservedFromVendorFull = vendorFullLines
    .map((line) => line.trim())
    .filter((line) => {
      if (/^Until your bag is fully expanded$/i.test(line)) {
        return showAllCount >= 20 || separated.length >= 40
      }
      if (/^Every seller stocks it:$/i.test(line)) {
        return showAllCount >= 20 || separated.length >= 40
      }
      return false
    })
  const proseOut = [...new Set([...preservedFromVendorFull, ...preservedCatalogProse, ...displayProse])]

  for (const row of vendors) {
    if (row.seller.trim()) continue
    if (/Street Vendor #/i.test(row.shop)) {
      const who = sellerForStreetVendorFromTokens(separated, row.shop)
      if (who) row.seller = who
    }
  }

  vendors = vendors.filter((row) => !/^Shop$/i.test(row.shop.trim()))
  vendors = vendors.filter((row) => {
    if (!isCatalogShopRoleSeller(row.seller)) return true
    const shopKey = normalizeVendorShop(row.shop)
    return !vendors.some(
      (other) =>
        other !== row &&
        normalizeVendorShop(other.shop) === shopKey &&
        !other.seller.trim() &&
        other.prices.some((price) => price.label !== 'Sell price' && price.copper > 0),
    )
  })
  vendors = dropRedundantPricelessSellerRows(vendors)

  for (const row of vendors) {
    const shopKey = normalizeVendorShop(row.shop)
    if (
      row.seller.trim() === "Greymane Provisioner's Shop" &&
      shopKey === normalizeVendorShop('Greymane Castle Consumables') &&
      separated.includes('Housing General') &&
      vendorQuotes.some(
        (entry) =>
          entry.kind === 'vendor' &&
          normalizeVendorShop(entry.label) === shopKey,
      )
    ) {
      row.seller = ''
    }
  }

  const dedupedVendors = (() => {
    const map = new Map<string, SoldByVendorRow>()
    for (const row of vendors) {
      const seller = row.seller.trim()
      const shopKey = normalizeVendorShop(row.shop)
      const key = `${seller.toLowerCase()}|${shopKey}`
      const existing = map.get(key)
      if (!existing) {
        map.set(key, { ...row, prices: [...row.prices] })
        continue
      }
      if (!existing.seller && seller) existing.seller = seller
      if (!existing.requirement && row.requirement) existing.requirement = row.requirement
      for (const price of row.prices) pushUniquePrice(existing, price.label, price.copper)
    }
    return [...map.values()]
  })()

  return { proseLines: proseOut, sellCopper, vendors: dedupedVendors }
}

export function presentSoldBySection(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[] = [],
  sellerReadableShops: ReadonlyMap<string, string> = new Map(),
  vendorShopAliases: ReadonlyMap<string, string> = new Map(),
  vendorFullLines: string[] = [],
): SectionPresentation {
  const { proseLines, sellCopper, vendors } = collectSoldByRows(
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
  )
  const entries: SectionEntry[] = []
  for (const line of proseLines) entries.push({ kind: 'line', text: line })

  const sellPriceRow = sellCopper != null ? sellPriceRowFromCopper(sellCopper) : null
  const attachSellToLoneVendor =
    sellPriceRow != null &&
    vendors.length === 1 &&
    vendors[0]!.prices.some((price) => price.label === 'Buyback price')

  for (const row of vendors) {
    const prices: Array<{ label: string; copper: number }> = row.prices.map((price) => {
      if (price.label === 'Sell price') return sellPriceRowFromCopper(price.copper)
      return { label: price.label, copper: price.copper }
    })
    if (attachSellToLoneVendor && sellPriceRow) prices.unshift(sellPriceRow)
    entries.push({
      kind: 'vendor',
      seller: row.seller,
      shop: row.shop,
      requirement: row.requirement,
      prices,
    })
  }

  if (sellPriceRow != null && !attachSellToLoneVendor) {
    entries.push(sellPriceSectionEntry(sellCopper!))
  }

  return { chips: [], storedLines: proseLines, unsplittable: [], entries }
}