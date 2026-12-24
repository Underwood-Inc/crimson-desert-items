import { isBarePrice } from './storedPriceTokens.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import type { SectionChip, SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'

export const VALUE_TOKEN =
  /^(?:Lv\.?\s*[+-]?\d+(?:\s*→\s*Lv\.?\s*[+-]?\d+)?|[+-]?\d[\d,]*(?:\.\d+)?%?(?:\s*→\s*[+-]?\d[\d,]*(?:\.\d+)?%?)?|.+s*→\s*.+)$/i
export const QUANTITY_TOKEN = /^(?:\d+\s*[×xX]|[×xX]\s*\d+|×\s*\d+|\d+)$/
export const PLUS_TOKEN = /^\+\d[\d,]*(?:\.\d+)?%?$/
export const CHANCE_TOKEN = /(?:chance|per kill)/i
export const PLACE_TOKEN = /^·\s*\d+\s+places?$/i
export const REBUY_LABELS = ['Store', 'Location', 'Stock', 'Price']

export function words(token: string): string[] {
  return token.trim().split(/\s+/).filter(Boolean)
}

export function isFactToken(token: string): boolean {
  const text = token.trim()
  return (
    CHANCE_TOKEN.test(text) ||
    PLUS_TOKEN.test(text) ||
    QUANTITY_TOKEN.test(text) ||
    VALUE_TOKEN.test(text) ||
    PLACE_TOKEN.test(text) ||
    /[×xX]\s*\d|\d\s*[×xX]|%/.test(text)
  )
}

export function isProse(token: string): boolean {
  const text = token.trim()
  if (!text || isFactToken(text)) return false
  if (text.length > 90) return true
  if (/[.!?]$/.test(text) && words(text).length > 5) return true
  if (/\.\s+\S/.test(text)) return true
  if (words(text).length > 6 && /,/.test(text)) return true
  if (words(text).length > 6 && /\b(the|a|an|and|or|of|with|to|for)$/i.test(text)) return true
  return false
}

export function isValue(token: string): boolean {
  return VALUE_TOKEN.test(token.trim())
}

export function isQuantity(token: string): boolean {
  return QUANTITY_TOKEN.test(token.trim())
}

export function tokenString(token: string | number): string {
  return typeof token === 'number' ? String(token) : token.trim()
}

export function isStoredPriceToken(token: string | number): boolean {
  if (typeof token === 'number') return Number.isFinite(token)
  return isBarePrice(token)
}

export function sectionTokens(section: RestoredSection): string[] {
  if (section.lineTokens.length > 0) return section.lineTokens.map((token) => tokenString(token)).filter(Boolean)
  return section.lines.map((line) => line.trim()).filter(Boolean)
}

export function headerIndex(tokens: string[], labels: string[]): number {
  for (let index = 0; index <= tokens.length - labels.length; index += 1) {
    if (labels.every((label, offset) => String(tokens[index + offset] ?? '').trim() === label)) {
      return index
    }
  }
  return -1
}

export function pushChip(
  chips: SectionChip[],
  label: string,
  value: string,
  stored: string,
  entries?: SectionEntry[],
  valueKind?: SectionChip['valueKind'],
  valueCopper?: number,
) {
  const chip = { label, value, stored, valueKind, valueCopper }
  chips.push(chip)
  entries?.push({ kind: 'chip', chip })
}

export function pushVendor(
  entries: SectionEntry[],
  seller: string,
  shop: string,
  priceCopper?: number | null,
  priceLabel?: string,
  prices?: Array<{ label: string; copper: number }>,
) {
  entries.push({ kind: 'vendor', seller, shop, priceCopper, priceLabel, prices })
}

export function pushLine(storedLines: string[], text: string, entries?: SectionEntry[]) {
  storedLines.push(text)
  entries?.push({ kind: 'line', text })
}

export function presentation(
  chips: SectionChip[],
  storedLines: string[],
  unsplittable: string[],
  entries: SectionEntry[],
): SectionPresentation {
  return { chips, storedLines, unsplittable, entries }
}

export function joinStoredFragments(parts: string[]): string {
  return parts.reduce((text, part) => {
    if (!text) return part
    return /^[.,;:!?)]/.test(part) ? `${text}${part}` : `${text} ${part}`
  }, '')
}
