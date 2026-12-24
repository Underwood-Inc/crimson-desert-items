import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

export function scrapedPriceLabel(kind: string, vendorName: string | null | undefined): string {
  if (kind === 'listed') return 'Listed price'
  const trimmed = vendorName?.trim()
  if (trimmed) return trimmed
  return kind
}

/** Reader-facing vendor/shop name beside a scraped quote, if any. */
export function scrapedQuotePlaceLabel(quote: ScrapedPriceQuote): string | null {
  if (quote.kind === 'listed') return null
  const trimmed = quote.label.trim()
  if (!trimmed || trimmed === 'Listed price' || /^th\.gl\b/i.test(trimmed)) return null
  return trimmed
}