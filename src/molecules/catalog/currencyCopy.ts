import type { StatedCurrency } from './currency.ts'

/** Next word after copper/silver when the token names the currency unit, not a stat or item name. */
const CURRENCY_UNIT_NEXT = new Set(['price', 'vendor', 'or', '='])

/** Previous word when copper/silver names the currency in UI copy phrases. */
const CURRENCY_UNIT_PREV = new Set(['in', 'or', 'as', 'and', 'known', 'stated', 'published'])

export function isCurrencyUnitWordInCopy(text: string, index: number, word: string): boolean {
  const unit = word.toLowerCase()
  if (unit !== 'copper' && unit !== 'silver') return false

  const after = text.slice(index + word.length).trimStart()
  const nextWord = after.match(/^(\w+)/)?.[1]?.toLowerCase() ?? ''
  if (CURRENCY_UNIT_NEXT.has(nextWord)) return true

  const before = text.slice(0, index).trimEnd()
  const prevWord = before.match(/(\w+)$/)?.[1]?.toLowerCase() ?? ''
  if (CURRENCY_UNIT_PREV.has(prevWord)) return true
  if (/\d$/.test(before)) return true
  if (index === 0 && unit === 'copper' && nextWord === 'vendor') return true

  return false
}

export function currencyUnitMatchesInCopy(text: string): Array<{ index: number; length: number; unit: StatedCurrency }> {
  const matches: Array<{ index: number; length: number; unit: StatedCurrency }> = []
  const pattern = /\b(copper|silver)\b/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) != null) {
    const word = match[1]!
    if (!isCurrencyUnitWordInCopy(text, match.index, word)) continue
    matches.push({
      index: match.index,
      length: word.length,
      unit: word.toLowerCase() as StatedCurrency,
    })
  }
  return matches
}