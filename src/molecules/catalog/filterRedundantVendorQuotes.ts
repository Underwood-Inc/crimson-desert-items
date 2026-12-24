import type { ScrapedPriceQuote, VendorPriceQuote } from '../../atoms/craftingCatalog.ts'
import { vendorQuoteToCopper } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'

function compactVendorLabel(label: string): string {
  return label
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s*·\s*/g, ' ')
}

function vendorLabelsMatch(storedLabel: string, scrapedLabel: string): boolean {
  const a = compactVendorLabel(storedLabel)
  const b = compactVendorLabel(scrapedLabel)
  if (a === b) return true
  if (a.includes(b) || b.includes(a)) return true
  const aParts = a.split('/').map((p) => p.trim())
  const bParts = b.split('/').map((p) => p.trim())
  return aParts.some((part) => part && bParts.some((other) => other.includes(part) || part.includes(other)))
}

export function filterRedundantStoredVendorQuotes(
  stored: VendorPriceQuote[],
  scraped: ScrapedPriceQuote[],
): VendorPriceQuote[] {
  const vendorScraped = scraped.filter((quote) => quote.kind === 'vendor')
  if (vendorScraped.length === 0) return stored
  const scrapedCoppers = new Set(
    vendorScraped.map((scraped) => toCopper(scraped.value, scraped.currency)),
  )
  return stored.filter((quote) => {
    const copper = vendorQuoteToCopper(quote)
    if (copper == null) return false
    if (!scrapedCoppers.has(copper)) return false
    const duplicate = vendorScraped.some((scraped) => {
      const scrapedCopper = toCopper(scraped.value, scraped.currency)
      if (scrapedCopper !== copper) return false
      if (vendorLabelsMatch(quote.label, scraped.label)) return true
      const stored = compactVendorLabel(quote.label)
      return (
        stored.includes('street vendor') && scraped.label.toLowerCase().includes('street vendor')
      )
    })
    return !duplicate
  })
}

/** Drop stored vendor lines superseded by scraped buy prices at the same copper amount. */
export function storedVendorQuotesBesideScraped(
  stored: VendorPriceQuote[],
  scraped: ScrapedPriceQuote[],
): VendorPriceQuote[] {
  const vendorScraped = scraped.filter((quote) => quote.kind === 'vendor')
  if (vendorScraped.length === 0) return stored
  const scrapedCoppers = new Set(
    vendorScraped.map((entry) => toCopper(entry.value, entry.currency)),
  )
  return stored.filter((quote) => {
    const copper = vendorQuoteToCopper(quote)
    if (copper == null) return true
    return !scrapedCoppers.has(copper)
  })
}