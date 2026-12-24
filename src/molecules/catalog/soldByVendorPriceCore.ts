// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'
import { normalizeVendorShop, vendorShopNamesMatch } from './vendorPresentation.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectTypes.ts'
import { parseShopQuoteLabel } from './soldByVendorQuoteParse.ts'

export function isBarePriceToken(token: string): boolean {
  return bareStoredPriceToCopper(token) != null
}

export function scrapedShopMatchesLabel(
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

export function preferredVendorBuyPrices(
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

export function storedPriceIsSellLeak(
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

export function scrapedVendorQuoteForShop(
  shop: string,
  vendorQuotes: ScrapedPriceQuote[],
  vendorShopAliases: ReadonlyMap<string, string>,
): ScrapedPriceQuote | undefined {
  return vendorQuotes.find(
    (quote) => quote.kind === 'vendor' && scrapedShopMatchesLabel(shop, quote.label, vendorShopAliases),
  )
}


export function pushUniquePrice(row: SoldByVendorRow, label: string, copper: number) {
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

export function collapseDuplicateBuyPrices(row: SoldByVendorRow): SoldByVendorRow {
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


export function sortPrices(prices: LabeledVendorPrice[]): LabeledVendorPrice[] {
  const order = (label: string) =>
    label === 'Sell price' ? 0 : label === 'Buyback price' ? 1 : label === 'Buy from vendor' ? 2 : 3
  return [...prices].sort((a, b) => order(a.label) - order(b.label) || a.copper - b.copper)
}

