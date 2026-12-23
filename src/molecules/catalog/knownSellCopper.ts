import { bareStoredPriceToCopper } from './craftingCost.ts'
import { toCopper } from './currency.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

export function knownSellCopperFromQuotes(
  scrapedQuotes: ScrapedPriceQuote[],
  storedSellPrice: string | null,
): number | null {
  const sells = scrapedQuotes.filter((quote) => quote.kind === 'sell')
  if (sells.length > 0) {
    const values = sells.map((quote) => toCopper(quote.value, quote.currency))
    if (values.some((value) => value !== values[0])) return null
    return values[0] ?? null
  }
  return bareStoredPriceToCopper(storedSellPrice)
}