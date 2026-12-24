import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, parseStoredPrice } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'

export interface LabeledSellQuote {
  label: string
  copper: number
  source: 'th.gl' | 'stored' | 'catalog'
}

/** One sell row when sources agree; otherwise label each distinct source. */
export function labeledSellQuotes(
  scrapedQuotes: ScrapedPriceQuote[],
  storedSellPrice: string | number | null,
  cannotSell: boolean,
): LabeledSellQuote[] {
  if (cannotSell) return []
  const out: LabeledSellQuote[] = []
  const thglSells = scrapedQuotes.filter((q) => q.kind === 'sell' && q.label === 'th.gl PRICE')
  const storedValue = parseStoredPrice(storedSellPrice)
  const storedCopper = bareStoredPriceToCopper(storedSellPrice)

  for (const quote of thglSells) {
    const copper = toCopper(quote.value, quote.currency)
    if (!out.some((row) => row.copper === copper && row.source === 'th.gl')) {
      out.push({ label: 'Sell price (th.gl)', copper, source: 'th.gl' })
    }
  }

  if (storedCopper != null) {
    const agrees = out.length > 0 && out.every((row) => row.copper === storedCopper)
    if (!agrees) {
      out.push({
        label: storedValue != null ? 'Sell price (stored)' : 'Sell price (stored, currency not stated)',
        copper: storedCopper,
        source: 'stored',
      })
    }
  } else if (storedSellPrice != null && String(storedSellPrice).trim() && storedValue == null) {
    const parsed = Number(String(storedSellPrice).replaceAll(',', ''))
    if (Number.isFinite(parsed)) {
      out.push({
        label: 'Sell price (stored, currency not stated)',
        copper: parsed,
        source: 'stored',
      })
    }
  }

  if (out.length === 0) return []
  if (out.length === 1) {
    return [{ ...out[0]!, label: 'Sell price' }]
  }
  const uniqueCopper = new Set(out.map((row) => row.copper))
  if (uniqueCopper.size === 1) {
    return [{ label: 'Sell price', copper: out[0]!.copper, source: 'catalog' }]
  }
  return out
}