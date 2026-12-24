import { toCopper } from './currency.ts'
import type { CraftingItemPrice, ScrapedPriceQuote, VendorPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, parseStoredPrice, vendorQuoteToCopper } from './storedPriceTokens.ts'
import type { CostBasis } from './craftingCostTypes.ts'

const NAMED_VENDOR_LABELS = new Set(['th.gl listed price', 'th.gl price'])

function isNamedVendorQuote(quote: ScrapedPriceQuote): boolean {
  if (quote.kind !== 'vendor') return false
  const label = quote.label.trim().toLowerCase()
  if (NAMED_VENDOR_LABELS.has(label)) return false
  return label.length > 0 && label !== 'vendor'
}

function copperVendorAmountsForItem(item: CraftingItemPrice): number[] {
  const amounts: number[] = []
  for (const quote of item.scrapedQuotes ?? []) {
    if (!isNamedVendorQuote(quote)) continue
    amounts.push(toCopper(quote.value, quote.currency))
  }
  for (const quote of item.vendorQuotes ?? []) {
    const copper = vendorQuoteToCopper(quote)
    if (copper != null) amounts.push(copper)
  }
  return amounts
}

function listedCopperAmountsForItem(item: CraftingItemPrice): number[] {
  return (item.scrapedQuotes ?? [])
    .filter((quote) => quote.kind === 'listed')
    .map((quote) => toCopper(quote.value, quote.currency))
}

/** Same display name, different catalog rows — prefer the one with vendor/scraped purchase data. */
const CRAFT_MATERIAL_ID_PREFERENCE = new Map([
  ['Cogwheel', 'miscellaneous-cogwheel'],
  ['Lubricant', 'miscellaneous-lubricant'],
  ['Small Battery', 'miscellaneous-small-battery'],
])

export function narrowCraftMaterialMatches(
  name: string,
  matches: CraftingItemPrice[],
): CraftingItemPrice[] {
  if (matches.length <= 1) return matches
  const preferredId = CRAFT_MATERIAL_ID_PREFERENCE.get(name)
  if (preferredId) {
    const preferred = matches.filter((item) => item.id === preferredId)
    if (preferred.length === 1) return preferred
  }
  const priced = matches.filter((item) => copperVendorAmountsForItem(item).length > 0)
  if (priced.length === 1) return priced
  return matches
}

export function indexItems(items: CraftingItemPrice[]): Map<string, CraftingItemPrice[]> {
  const byName = new Map<string, CraftingItemPrice[]>()
  for (const item of items) {
    const key = item.name
    const list = byName.get(key) ?? []
    list.push(item)
    byName.set(key, list)
  }
  return byName
}

export function sharedBuy(matches: CraftingItemPrice[]): { text: number | null; value: number | null; note: string } {
  if (matches.length === 0) {
    return { text: null, value: null, note: 'No catalog item matches this material name.' }
  }
  const parsed = matches.map((item) => ({
    text: parseStoredPrice(item.buyPrice),
    value: parseStoredPrice(item.buyPrice),
  }))
  if (parsed.some((entry) => entry.value == null)) {
    return {
      text: matches.length === 1 ? parseStoredPrice(matches[0]?.buyPrice ?? null) : null,
      value: null,
      note:
        matches.length === 1
          ? 'Buy price unknown'
          : 'Buy price unknown because a matching catalog item has no stored Buy price.',
    }
  }
  const first = parsed[0]?.value ?? null
  if (parsed.some((entry) => entry.value !== first)) {
    return {
      text: null,
      value: null,
      note: 'Buy price unknown because matching catalog items store different Buy prices.',
    }
  }
  return {
    text: first,
    value: first,
    note: 'Buy price',
  }
}

export function sharedSell(matches: CraftingItemPrice[]): { text: string | null; value: number | null } {
  if (matches.length !== 1 || !matches[0] || matches[0].cannotSell) {
    return { text: null, value: null }
  }
  const sell = matches[0].sellPrice
  return {
    text: sell == null ? null : String(sell),
    value: parseStoredPrice(sell),
  }
}

export function sharedVendor(matches: CraftingItemPrice[]): {
  unit: number | null
  quotes: VendorPriceQuote[]
  note: string
} {
  const quotes = matches.flatMap((item) => item.vendorQuotes ?? [])
  if (matches.length === 0) {
    return { unit: null, quotes, note: 'No catalog item matches this material name.' }
  }
  const perMatch = matches.map((item) => item.vendorQuotes ?? [])
  if (perMatch.every((entry) => entry.length === 0)) {
    return { unit: null, quotes, note: 'Vendor price unknown' }
  }
  if (perMatch.some((entry) => entry.length === 0)) {
    return {
      unit: null,
      quotes,
      note: 'Vendor price unknown because a matching catalog item has no stored vendor price.',
    }
  }
  const lows = perMatch.map((entry) => Math.min(...entry.map((quote) => quote.value)))
  if (lows.some((value) => value !== lows[0])) {
    return {
      unit: null,
      quotes,
      note: 'Vendor price unknown because matching catalog items store different vendor prices.',
    }
  }
  return { unit: lows[0] ?? null, quotes, note: 'Vendor price' }
}

/** th.gl item-page listed copper when the item has no named vendor rows (material list price). */
export function sharedListedCopper(matches: CraftingItemPrice[]): number | null {
  if (matches.length === 0) return null
  if (matches.some((item) => copperVendorAmountsForItem(item).length > 0)) return null
  const perMatch = matches.map((item) => listedCopperAmountsForItem(item))
  if (perMatch.every((amounts) => amounts.length === 0)) return null
  if (perMatch.some((amounts) => amounts.length === 0)) return null
  const lows = perMatch.map((amounts) => Math.min(...amounts))
  if (lows.some((value) => value !== lows[0])) return null
  const unit = lows[0] ?? null
  if (unit == null || unit <= 0) return null
  return unit
}

export function sharedCopperVendor(matches: CraftingItemPrice[]): {
  unit: number | null
  quotes: ScrapedPriceQuote[]
} {
  const quotes = matches.flatMap((item) =>
    (item.scrapedQuotes ?? []).filter((quote) => isNamedVendorQuote(quote)),
  )
  if (matches.length === 0) return { unit: null, quotes }
  const perMatch = matches.map((item) => copperVendorAmountsForItem(item))
  if (perMatch.every((amounts) => amounts.length === 0)) return { unit: null, quotes }
  if (perMatch.some((amounts) => amounts.length === 0)) return { unit: null, quotes }
  const lows = perMatch.map((amounts) => Math.min(...amounts))
  if (lows.some((value) => value !== lows[0])) return { unit: null, quotes }
  return { unit: lows[0] ?? null, quotes }
}

export function sharedBuyCopper(matches: CraftingItemPrice[]): number | null {
  if (matches.length === 0) return null
  const values = matches.map((item) => bareStoredPriceToCopper(item.buyPrice))
  if (values.some((value) => value == null)) return null
  const first = values[0] ?? null
  if (values.some((value) => value !== first)) return null
  return first
}

export function sharedCopperSell(matches: CraftingItemPrice[]): number | null {
  if (matches.length !== 1 || !matches[0] || matches[0].cannotSell) return null
  const item = matches[0]
  const sells = (item.scrapedQuotes ?? []).filter((quote) => quote.kind === 'sell')
  if (sells.length > 0) {
    const values = sells.map((quote) => toCopper(quote.value, quote.currency))
    if (values.some((value) => value !== values[0])) return null
    return values[0] ?? null
  }
  return bareStoredPriceToCopper(item.sellPrice)
}

export function sharedSilver(matches: CraftingItemPrice[]): { base: number | null; max: number | null } {
  if (matches.length !== 1 || !matches[0] || matches[0].silverBase == null) {
    return { base: null, max: null }
  }
  return { base: matches[0].silverBase, max: matches[0].silverMax }
}

export function chooseUnitCost(
  purchaseUnit: number | null,
  craftUnit: number | null,
): { unitCost: number | null; basis: CostBasis; note: string } {
  if (purchaseUnit != null && craftUnit != null) {
    if (craftUnit < purchaseUnit) {
      return {
        unitCost: craftUnit,
        basis: 'craft',
        note: 'Craft cost is lower than the lowest copper vendor price.',
      }
    }
    return {
      unitCost: purchaseUnit,
      basis: 'vendor',
      note: 'Copper vendor price',
    }
  }
  if (purchaseUnit != null) {
    return {
      unitCost: purchaseUnit,
      basis: 'vendor',
      note: 'Copper vendor price',
    }
  }
  if (craftUnit != null) return { unitCost: craftUnit, basis: 'craft', note: 'Craft cost from copper recipe prices.' }
  return { unitCost: null, basis: 'unknown', note: 'Price unknown' }
}


