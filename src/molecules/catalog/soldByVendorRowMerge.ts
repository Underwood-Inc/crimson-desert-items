// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { toCopper } from './currency.ts'
import { normalizeVendorShop, expandShopLabel, isNamedFarmOrApiaryOwner, type VendorListingRow } from './vendorPresentation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import {
  pushUniquePrice,
  preferredVendorBuyPrices,
  storedPriceIsSellLeak,
  vendorPriceLabel,
  scrapedShopMatchesLabel,
} from './soldByVendorPriceCore.ts'
import { parseShopQuoteLabel } from './soldByVendorQuoteParse.ts'
import {
  canonicalProvisionerShop,
  resolveScrapedVendorRow,
  storedShopTokenForSeller,
  sanitizeVendorSeller,
} from './soldByVendorShop.ts'
import { sellerForStreetVendorFromTokens } from './soldByCollectParse.ts'

export function dropRedundantPricelessSellerRows(vendors: SoldByVendorRow[]): SoldByVendorRow[] {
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


export function vendorRowMatchesScrapedQuote(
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


export function collapseVendorRowsBySellerShop(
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


export function ensureAllScrapedVendorQuotes(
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

