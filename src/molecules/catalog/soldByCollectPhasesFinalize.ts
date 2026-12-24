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

import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'

export function collectSoldByRowsPhaseTwo(
  ctx: SoldByCollectContinuation,
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const {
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
    mergeDuplicateShops,
    attachSellerForShop,
    attachSellersFromStoredCatalog,
    learnGate,
  } = ctx
  let { vendors } = ctx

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
