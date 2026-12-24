import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { priceDisplayFromCopper } from './currency.ts'
import type { SectionChip, SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'

function pushChip(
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

function pushLine(storedLines: string[], text: string, entries?: SectionEntry[]) {
  storedLines.push(text)
  entries?.push({ kind: 'line', text })
}

function presentation(
  chips: SectionChip[],
  storedLines: string[],
  unsplittable: string[],
  entries: SectionEntry[],
): SectionPresentation {
  return { chips, storedLines, unsplittable, entries }
}

const ITEM_STAT_VALUE_LABELS = new Set(['Buy', 'Sell', 'Source'])

export function looksLikeMash(token: string): boolean {
  const text = token.trim()
  if (!text || text.includes(' ') || text.length < 12) return false
  return /[a-z][A-Z].*\d|\d[A-Za-z]{3,}/.test(text)
}

export function presentItemStats(
  tokens: string[],
  isProse: (token: string) => boolean,
  isName: (token: string) => boolean,
  isValue: (token: string) => boolean,
): SectionPresentation {
  const chips: SectionChip[] = []
  const storedLines: string[] = []
  const unsplittable: string[] = []
  const entries: SectionEntry[] = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''

    if (looksLikeMash(token)) {
      unsplittable.push(token)
      pushChip(chips, token, '', token, entries)
      index += 1
      continue
    }

    if (isProse(token)) {
      pushLine(storedLines, token, entries)
      index += 1
      continue
    }

    if (token === 'Usable by:') {
      const names: string[] = []
      let cursor = index + 1
      while (cursor < tokens.length) {
        const candidate = tokens[cursor] ?? ''
        if (candidate === ',') {
          cursor += 1
          continue
        }
        if (
          isProse(candidate) ||
          candidate === 'Locked' ||
          ITEM_STAT_VALUE_LABELS.has(candidate) ||
          isValue(tokens[cursor + 1] ?? '')
        ) {
          break
        }
        if (!isName(candidate)) break
        names.push(candidate)
        cursor += 1
      }
      pushChip(chips, token, names.join(', '), names.length > 0 ? `${token} ${names.join(', ')}` : token, entries)
      index = cursor
      continue
    }

    if ((ITEM_STAT_VALUE_LABELS.has(token) || (isName(token) && isValue(next))) && next && !isProse(next)) {
      const isBuySell = token === 'Buy' || token === 'Sell'
      const priceKind = ITEM_STAT_VALUE_LABELS.has(token) && isBuySell ? 'price' : 'text'
      if (isBuySell) {
        const copper = bareStoredPriceToCopper(next)
        if (copper != null) {
          const display = priceDisplayFromCopper(copper)
          pushChip(chips, token, display.amountText, `${token} ${display.amountText}`, entries, priceKind, copper)
          index += 2
          continue
        }
      }
      pushChip(chips, token, next, `${token} ${next}`, entries, priceKind)
      index += 2
      continue
    }

    pushChip(chips, token, '', token, entries)
    index += 1
  }
  return presentation(chips, storedLines, unsplittable, entries)
}

export function presentMountStats(tokens: string[], isName: (token: string) => boolean): SectionPresentation {
  const chips: SectionChip[] = []
  const entries: SectionEntry[] = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    if (isName(token) && /^\d+(?:\.\d+)?$/.test(String(next))) {
      pushChip(chips, token, String(next), `${token} ${next}`, entries, 'text')
      index += 2
      continue
    }
    pushChip(chips, token, '', token, entries, 'text')
    index += 1
  }
  return presentation(chips, [], [], entries)
}