import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import type { SectionEntry } from './sectionPresentationTypes.ts'

export function sellPriceRowFromCopper(copper: number): { label: string; copper: number } {
  return { label: 'Sell price', copper }
}

export function sellPriceSectionEntry(copper: number): SectionEntry {
  return {
    kind: 'vendor',
    seller: '',
    shop: "This item's sell price",
    prices: [sellPriceRowFromCopper(copper)],
  }
}

export function sellPriceSectionEntryFromStoredToken(token: string | number): SectionEntry {
  const copper = bareStoredPriceToCopper(token)
  return {
    kind: 'vendor',
    seller: '',
    shop: "This item's sell price",
    prices: copper != null ? [sellPriceRowFromCopper(copper)] : [],
  }
}