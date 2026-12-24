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
import {
  dropRedundantPricelessSellerRows,
  collapseVendorRowsBySellerShop,
  ensureAllScrapedVendorQuotes,
} from './soldByVendorRowMerge.ts'

import type { SoldByCollectMidState } from './soldByCollectMidState.ts'
import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'

export function collectSoldByRowsPhaseRefine(mid: SoldByCollectMidState): SoldByCollectContinuation {
  let {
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
    upsertVendorRow,
  } = mid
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
    vendors,
    upsertVendorRow,
    mergeDuplicateShops,
    attachSellerForShop,
    attachSellersFromStoredCatalog,
    learnGate,
  }

}
