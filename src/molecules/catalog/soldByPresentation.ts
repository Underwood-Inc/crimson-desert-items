import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'
import { sellPriceRowFromCopper, sellPriceSectionEntry } from './sellPricePresentation.ts'
import { collectSoldByRows } from './soldByCollectRows.ts'

export type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectRows.ts'
export { vendorPriceLabel, collectSoldByRows } from './soldByCollectRows.ts'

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