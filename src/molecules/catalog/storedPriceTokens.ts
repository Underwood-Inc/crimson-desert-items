import { toCopper } from './currency.ts'
import { soldBySectionTokenToCopper } from './priceCopper.ts'
import type { VendorPriceQuote } from '../../atoms/craftingCatalog.ts'

export function isBarePrice(text: string): boolean {
  return /^[\d,]+(?:\.\d+)?$/.test(text.trim())
}

/** Bare vendor tokens: integers are copper, decimals are silver (e.g. 1.20 → 1.2 silver). */
export function bareVendorPriceProps(text: string): { copper?: number; silver?: number } | null {
  const trimmed = text.trim()
  if (!isBarePrice(trimmed)) return null
  const value = Number(trimmed.replace(/,/g, ''))
  if (!Number.isFinite(value)) return null
  return trimmed.includes('.') ? { silver: value } : { copper: value }
}

/** Stored vendor/section price: JSON number is copper; legacy text uses decimal silver or integer copper. */
export function bareStoredPriceToCopper(text: string | number | null | undefined): number | null {
  if (text == null) return null
  if (typeof text === 'number' && Number.isFinite(text)) return Math.round(text)
  const props = bareVendorPriceProps(String(text))
  if (!props) return null
  if (props.silver != null) return toCopper(props.silver, 'silver')
  return props.copper ?? null
}

export function vendorQuoteToCopper(quote: VendorPriceQuote): number | null {
  return bareStoredPriceToCopper(quote.text)
}

function tokenTrim(token: string | number | undefined): string {
  if (token == null) return ''
  if (typeof token === 'number') return String(token)
  return token.trim()
}

export function parseVendorPriceQuotes(tokens: Array<string | number>): VendorPriceQuote[] {
  const quotes: VendorPriceQuote[] = []
  for (let index = 0; index < tokens.length; index++) {
    const raw = tokens[index]
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const previous = tokenTrim(tokens[index - 1])
      if (!previous || isBarePrice(previous) || /^show all\b/i.test(previous)) continue
      const labelParts: string[] = []
      for (let cursor = index - 1; cursor >= 0; cursor--) {
        const token = tokenTrim(tokens[cursor])
        if (!token || isBarePrice(token) || /^show all\b/i.test(token)) break
        labelParts.unshift(token)
      }
      const text = String(Math.round(raw))
      quotes.push({ value: Math.round(raw), text, label: labelParts.join(' · ') })
      continue
    }
    const text = tokenTrim(raw)
    if (!isBarePrice(text)) continue
    const previous = tokenTrim(tokens[index - 1])
    if (!previous || isBarePrice(previous) || /^show all\b/i.test(previous)) continue
    const labelParts: string[] = []
    for (let cursor = index - 1; cursor >= 0; cursor--) {
      const token = tokenTrim(tokens[cursor])
      if (!token || isBarePrice(token) || /^show all\b/i.test(token)) break
      labelParts.unshift(token)
    }
    quotes.push({
      value: Number(text),
      text,
      label: labelParts.join(' · '),
    })
  }
  return quotes
}

export function parseStoredPrice(value: string | number | null | undefined): number | null {
  if (value == null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed.replaceAll(',', ''))
  return Number.isFinite(parsed) ? Math.round(parsed) : null
}

export function soldByCatalogTokenToCopper(
  text: string | number | null | undefined,
  sellCopper: number | null,
): number | null {
  if (typeof text === 'number' && Number.isFinite(text)) {
    return soldBySectionTokenToCopper(String(Math.round(text)), sellCopper)
  }
  if (typeof text !== 'string') return null
  return soldByCatalogTokenToCopperFromText(text, sellCopper)
}

function soldByCatalogTokenToCopperFromText(
  text: string | null | undefined,
  sellCopper: number | null,
): number | null {
  if (text == null) return null
  const trimmed = text.trim()
  if (!isBarePrice(trimmed)) return null
  if (trimmed.includes('.')) return bareStoredPriceToCopper(trimmed)
  const intVal = Number(trimmed)
  if (!Number.isFinite(intVal)) return null
  const asCopper = intVal
  const asSilverCopper = toCopper(intVal, 'silver')
  if (sellCopper != null) {
    if (asSilverCopper === sellCopper) return asSilverCopper
    if (asCopper === sellCopper) return asCopper
  }
  return asCopper
}

