import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

/** One listed amount per item in UI and costing side maps. */
export function dedupeListedQuotes(quotes: ScrapedPriceQuote[]): ScrapedPriceQuote[] {
  const seen = new Set<string>()
  const out: ScrapedPriceQuote[] = []
  for (const quote of quotes) {
    if (quote.kind !== 'listed') continue
    const key = `${quote.value}|${quote.currency}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(quote)
  }
  return out
}