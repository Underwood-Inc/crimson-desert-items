// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, soldByCatalogTokenToCopper } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'
import {
  expandShopLabel,
  normalizeVendorShop,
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
  isCatalogShopRoleSeller,
  isNamedFarmOrApiaryOwner,
  isOwnerShorthandToken,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { sellerForReadableShop } from './sellerReadableShopIndex.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import {
  expandStoredSeparators,
  pricedRowsFromDuplicateTokens,
  sellerForStreetVendorFromTokens,
  filterVendorListingRows,
  isSkippableProseLine,
} from './soldByCollectParse.ts'
import {
  vendorPriceLabel,
  pushUniquePrice,
  collapseDuplicateBuyPrices,
  sortPrices,
  scrapedVendorQuoteForShop,
  storedPriceIsSellLeak,
  preferredVendorBuyPrices,
  scrapedShopMatchesLabel,
} from './soldByVendorPriceCore.ts'
import { parseShopQuoteLabel } from './soldByVendorQuoteParse.ts'
import {
  canonicalProvisionerShop,
  rowMergeKey,
  sellerForShop,
  catalogShopRoleSellerForShop,
  skipCatalogShopRoleSellerForScrapedRow,
  sanitizeVendorSeller,
  sanitizeVendorShopLabel,
  normalizeSellerShop,
  ronnieGreymaneCookShop,
  buildSellerReadableProvisionerShop,
  storedShopTokenForSeller,
  resolveScrapedVendorRow,
  isShortGeneralShop,
} from './soldByVendorShop.ts'
import {
  applyStoredRequirementsToVendors,
  attachRequirementsFromCatalogLines,
  sanitizeVendorRowRequirement,
} from './soldByCollectRequirements.ts'
import { collapseVendorRowsBySellerShop, ensureAllScrapedVendorQuotes } from './soldByVendorRowMerge.ts'

import type { SoldByCollectMidState } from './soldByCollectMidState.ts'

export function collectSoldByRowsPhaseBuild(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[],
  sellerReadableShops: ReadonlyMap<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  vendorFullLines: string[],
): SoldByCollectMidState {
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
  return {
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
    separated,
    lines,
    pairedStored,
    fullPaired,
    storedPairs,
    trustByOwner,
    proseLines,
    orphanPriceCoppers,
    sellCopper,
    vendorQuotes,
    readableBySeller,
    fullCatalogLines,
    catalogLinePool,
    globalAfterRequirement,
    globalOnceYouKnow,
    globalVendorWindow,
    requirementBySeller,
    attachedRequirements,
    byShop,
    vendors: [...byShop.values()],
    upsertVendorRow,
  }
}
