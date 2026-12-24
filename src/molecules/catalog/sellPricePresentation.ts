import { displayedCurrency } from './currency.ts'
import type { SectionEntry } from './sectionView.ts'

export function sellPriceRowFromCopper(copper: number): {
  label: string
  priceText: string
  currency: 'copper' | 'silver'
} {
  const display = displayedCurrency(copper)
  return { label: 'Sell price', priceText: display.amountText, currency: display.unit }
}

export function sellPriceSectionEntry(copper: number): SectionEntry {
  return {
    kind: 'vendor',
    seller: '',
    shop: "This item's sell price",
    prices: [sellPriceRowFromCopper(copper)],
  }
}

/** Recoverable Item Stats sell tokens are already silver-scale text (e.g. 15.1). */
export function sellPriceSectionEntryFromSilverToken(token: string): SectionEntry {
  const trimmed = token.trim()
  return {
    kind: 'vendor',
    seller: '',
    shop: "This item's sell price",
    prices: [{ label: 'Sell price', priceText: trimmed, currency: 'silver' }],
  }
}