import { isBarePrice } from './craftingCost.ts'
import { presentStatsSection } from './statsView.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'

export interface SectionChip {
  label: string
  value: string
  stored: string
}

export type SectionEntry =
  | { kind: 'chip'; chip: SectionChip }
  | { kind: 'line'; text: string }

export interface SectionPresentation {
  chips: SectionChip[]
  storedLines: string[]
  unsplittable: string[]
  entries: SectionEntry[]
}

const VALUE_TOKEN =
  /^(?:Lv\.?\s*[+-]?\d+(?:\s*→\s*Lv\.?\s*[+-]?\d+)?|[+-]?\d[\d,]*(?:\.\d+)?%?(?:\s*→\s*[+-]?\d[\d,]*(?:\.\d+)?%?)?|.+\s*→\s*.+)$/i
const QUANTITY_TOKEN = /^(?:\d+\s*[×xX]|[×xX]\s*\d+|×\s*\d+|\d+)$/
const PLUS_TOKEN = /^\+\d[\d,]*(?:\.\d+)?%?$/
const CHANCE_TOKEN = /(?:chance|per kill)/i
const PLACE_TOKEN = /^·\s*\d+\s+places?$/i
const PET_SLOTS = new Set(['Helm', 'Armor', 'Accessory'])
const PAIR_LABELS = new Set([
  'Crafted at',
  'Required to Learn',
  'Required Blueprint',
  'Crafting Station',
  'Cooldown',
  'Required Quest',
])
const ITEM_STAT_VALUE_LABELS = new Set(['Buy', 'Sell', 'Source'])
const QUANTITY_THEN_NAME = new Set(['Crafting Recipes'])
const CRAFTING_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])
const SOCKET_STAT_LABELS = new Set(['Attack', 'Attack Speed', 'Critical Rate', 'Defense', 'Movement Speed'])
const REBUY_LABELS = ['Store', 'Location', 'Stock', 'Price']
const VENDOR_PRICE_SECTIONS = new Set(['Sold By', 'Vendors', 'Recoverable Items'])

function compact(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase()
}

function words(token: string): string[] {
  return token.trim().split(/\s+/).filter(Boolean)
}

function isFactToken(token: string): boolean {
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

function isProse(token: string): boolean {
  const text = token.trim()
  if (!text || isFactToken(text)) return false
  if (text.length > 90) return true
  if (/[.!?]$/.test(text) && words(text).length > 5) return true
  if (/\.\s+\S/.test(text)) return true
  if (words(text).length > 6 && /,/.test(text)) return true
  if (words(text).length > 6 && /\b(the|a|an|and|or|of|with|to|for)$/i.test(text)) return true
  return false
}

function isValue(token: string): boolean {
  return VALUE_TOKEN.test(token.trim())
}

function isQuantity(token: string): boolean {
  return QUANTITY_TOKEN.test(token.trim())
}

function isName(token: string): boolean {
  const text = token.trim()
  if (!text || isProse(text) || isValue(text) || isQuantity(text) || PLUS_TOKEN.test(text)) return false
  return /[A-Za-z]/.test(text)
}

function endsSentence(token: string): boolean {
  return /[.!?]$/.test(token.trim())
}

function isSentenceGlue(token: string): boolean {
  const text = token.trim()
  if (!text || isFactToken(text)) return false
  if (text === ',' || text === '.' || text === ';') return true
  if (isProse(text)) return true
  return words(text).length <= 4 && /[A-Za-z]/.test(text)
}

function sectionTokens(section: RestoredSection): string[] {
  if (section.lineTokens.length > 0) return section.lineTokens.map((token) => token.trim()).filter(Boolean)
  return section.lines.map((line) => line.trim()).filter(Boolean)
}

function coveredByTokens(text: string, tokens: string[]): boolean {
  const needle = compact(text)
  if (!needle) return true
  if (tokens.some((token) => compact(token) === needle)) return true
  return compact(tokens.join('')).includes(needle)
}

function extraTexts(section: RestoredSection): string[] {
  const extras: string[] = []
  for (const table of section.tables) {
    for (const header of table.headers) if (header.trim()) extras.push(header.trim())
    for (const row of table.rows) {
      for (const cell of row.cells) if (cell.trim()) extras.push(cell.trim())
    }
  }
  for (const link of section.links) if (link.trim()) extras.push(link.trim())
  return extras
}

function pushChip(chips: SectionChip[], label: string, value: string, stored: string, entries?: SectionEntry[]) {
  const chip = { label, value, stored }
  chips.push(chip)
  entries?.push({ kind: 'chip', chip })
}

function attachBareVendorPrice(
  chips: SectionChip[],
  entries: SectionEntry[],
  priceToken: string,
): boolean {
  const last = chips[chips.length - 1]
  if (!last || last.value) return false
  last.value = priceToken
  last.stored = `${last.label} ${priceToken}`
  const lastEntry = entries[entries.length - 1]
  if (lastEntry?.kind === 'chip') lastEntry.chip = last
  return true
}

function pushLine(storedLines: string[], text: string, entries?: SectionEntry[]) {
  storedLines.push(text)
  entries?.push({ kind: 'line', text })
}

function presentation(chips: SectionChip[], storedLines: string[], unsplittable: string[], entries: SectionEntry[]): SectionPresentation {
  return { chips, storedLines, unsplittable, entries }
}

function looksLikeMash(token: string): boolean {
  const text = token.trim()
  if (!text || text.includes(' ') || text.length < 12) return false
  return /[a-z][A-Z].*\d|\d[A-Za-z]{3,}/.test(text)
}

function presentItemStats(tokens: string[]): SectionPresentation {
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
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }

    pushChip(chips, token, '', token, entries)
    index += 1
  }
  return presentation(chips, storedLines, unsplittable, entries)
}

function presentMountStats(tokens: string[]): SectionPresentation {
  const chips: SectionChip[] = []
  const entries: SectionEntry[] = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    if (isName(token) && /^\d+(?:\.\d+)?$/.test(next)) {
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }
    pushChip(chips, token, '', token, entries)
    index += 1
  }
  return presentation(chips, [], [], entries)
}

function isUnfinished(token: string): boolean {
  const text = token.trim()
  if (!text || endsSentence(text)) return false
  return /[,:]$/.test(text) || /\b(the|a|an|and|or|of|with|to|for)$/i.test(text)
}

function expandStoredSeparators(tokens: string[]): string[] {
  return tokens.flatMap((token) => {
    if (!token.includes(' · ')) return [token]
    const parts = token.split(' · ').map((part) => part.trim()).filter(Boolean)
    return parts.length > 1 ? parts : [token]
  })
}

function splitNamedAlternatives(token: string): string[] | null {
  const text = token.trim()
  if (!text.includes(',') || /[.!?]/.test(text)) return null
  if (/^\d[\d,]*$/.test(text) || /^[\d,]+(?:\.\d+)?$/.test(text) || /^0(?:,0)+s$/.test(text)) return null
  const parts = text.split(',').map((part) => part.trim()).filter(Boolean)
  if (parts.length < 2) return null
  if (parts.some((part) => /^(?:the|vol\.)\b/i.test(part))) return null
  if (parts.some((part) => words(part).length > 8 || !/[A-Za-z]/.test(part))) return null
  return parts
}

function expandNamedAlternatives(tokens: string[], title: string): string[] {
  return tokens.flatMap((token) => {
    const parts = splitNamedAlternatives(token)
    if (!parts) return [token]
    if (CRAFTING_TITLES.has(title) || parts.length >= 3) return parts
    if ((title === 'Item Stats' || title === 'How to Obtain') && parts.every((part) => words(part).length <= 2)) return parts
    return [token]
  })
}

function isSocketContinuation(token: string, gearName: string): boolean {
  const text = token.trim()
  if (!text || (gearName && text === gearName)) return false
  if (SOCKET_STAT_LABELS.has(text) || isValue(text) || isQuantity(text) || /^Lv\.?\s*\d+/i.test(text)) return true
  if (gearName && (text.startsWith(`${gearName} `) || text.startsWith(`${gearName}(`))) return true
  return /(?:\d|%|\+|every sec|:|chance|Immunity|increases|acquired|restored|\bLv\b)/i.test(text)
}

function joinStoredFragments(parts: string[]): string {
  return parts.reduce((text, part) => {
    if (!text) return part
    return /^[.,;:!?)]/.test(part) ? `${text}${part}` : `${text} ${part}`
  }, '')
}

function presentSockets(tokens: string[]): SectionPresentation {
  const chips: SectionChip[] = []
  const entries: SectionEntry[] = []
  let index = 0
  while (index < tokens.length) {
    const gear = tokens[index] ?? ''
    const facts: string[] = []
    let cursor = index + 1
    while (cursor < tokens.length && isSocketContinuation(tokens[cursor] ?? '', gear)) {
      facts.push(tokens[cursor] ?? '')
      cursor += 1
    }
    const stored = facts.length > 0 ? `${gear} — ${facts.join(' ')}` : gear
    pushChip(chips, stored, '', stored, entries)
    index = cursor
  }
  return presentation(chips, [], [], entries)
}

function presentRebuy(tokens: string[]): SectionPresentation {
  const chips: SectionChip[] = []
  const storedLines: string[] = []
  const entries: SectionEntry[] = []
  const priceIndex = tokens.indexOf('Price')
  const headerStart = tokens.indexOf('Store')
  if (headerStart < 0 || priceIndex !== headerStart + 3 || tokens.slice(headerStart, headerStart + 4).join('|') !== REBUY_LABELS.join('|')) {
    return presentTokens(tokens, 'Rebuy from Merchant')
  }

  for (const token of tokens.slice(0, headerStart)) {
    if (isProse(token)) pushLine(storedLines, token, entries)
    else pushChip(chips, token, '', token, entries)
  }

  const rest = tokens.slice(priceIndex + 1)
  if (rest.length < 4) return presentTokens(tokens, 'Rebuy from Merchant')
  const store = rest[0] ?? ''
  const location = rest[rest.length - 3] ?? ''
  const stock = rest[rest.length - 2] ?? ''
  const price = rest[rest.length - 1] ?? ''
  const notes = rest.slice(1, rest.length - 3)

  pushChip(chips, 'Store', store, `Store ${store}`, entries)
  if (notes.length > 0) {
    pushLine(storedLines, joinStoredFragments(notes), entries)
  }
  pushChip(chips, 'Location', location, `Location ${location}`, entries)
  pushChip(chips, 'Stock', stock, `Stock ${stock}`, entries)
  pushChip(chips, 'Price', price, `Price ${price}`, entries)
  return presentation(chips, storedLines, [], entries)
}

function presentTokens(rawTokens: string[], title = ''): SectionPresentation {
  const separated = title === 'Sold By' || title === 'Vendors' ? expandStoredSeparators(rawTokens) : rawTokens
  const tokens = expandNamedAlternatives(separated, title)
  const chips: SectionChip[] = []
  const storedLines: string[] = []
  const unsplittable: string[] = []
  const entries: SectionEntry[] = []
  const sentence: string[] = []
  let index = 0

  const flush = () => {
    if (sentence.length === 0) return
    pushLine(storedLines, sentence.join(' '), entries)
    sentence.length = 0
  }

  const canContinue = (token: string) => {
    if (sentence.length === 0) return false
    const previous = sentence[sentence.length - 1] ?? ''
    if (token === ',' || token === '.' || token === 'and' || token === 'or') return true
    if (/^[a-z]/.test(token)) return true
    if (previous === ',' && isSentenceGlue(token) && !PAIR_LABELS.has(token)) return true
    if (isUnfinished(previous) && !PAIR_LABELS.has(token) && !isFactToken(token) && !isQuantity(token)) return true
    if (isName(token) && tokens.slice(index, index + 3).includes('.')) return true
    return false
  }

  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''

    if (looksLikeMash(token)) {
      flush()
      unsplittable.push(token)
      pushChip(chips, token, '', token, entries)
      index += 1
      continue
    }

    if (canContinue(token)) {
      sentence.push(token)
      index += 1
      continue
    }

    if ((token === '.' || token === ',') && sentence.length === 0 && storedLines.length > 0) {
      storedLines[storedLines.length - 1] = `${storedLines[storedLines.length - 1]} ${token}`
      const last = entries[entries.length - 1]
      if (last?.kind === 'line') last.text = storedLines[storedLines.length - 1] ?? last.text
      index += 1
      continue
    }

    flush()

    if (VENDOR_PRICE_SECTIONS.has(title) && isBarePrice(token)) {
      if (attachBareVendorPrice(chips, entries, token)) {
        index += 1
        continue
      }
    }

    if (isProse(token) || token === ',' || /^[a-z]/.test(token)) {
      sentence.push(token)
      index += 1
      continue
    }

    if (PAIR_LABELS.has(token) && next && !isProse(next) && !PAIR_LABELS.has(next)) {
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }

    if (isName(token) && PLUS_TOKEN.test(next)) {
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }

    if (title === 'Pet Gear' && isName(token) && PET_SLOTS.has(next)) {
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }

    if ((title === 'Dropped By' || title.startsWith('From ')) && isName(token) && CHANCE_TOKEN.test(next)) {
      const extras = [next]
      let cursor = index + 2
      while (PLACE_TOKEN.test(tokens[cursor] ?? '')) {
        extras.push(tokens[cursor] ?? '')
        cursor += 1
      }
      pushChip(chips, token, extras.join(' '), `${token} ${extras.join(' ')}`, entries)
      index = cursor
      continue
    }

    if (title === 'Starting Equipment' && isName(token) && next === 'Wears it from the start') {
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }

    if (QUANTITY_THEN_NAME.has(title) && isQuantity(token) && isName(next)) {
      pushChip(chips, next, token, `${token} ${next}`, entries)
      index += 2
      continue
    }

    if (isName(token) && /^(?:[×xX]\s*\d+|\d+\s*[×xX])$/.test(next)) {
      pushChip(chips, token, next, `${token} ${next}`, entries)
      index += 2
      continue
    }

    pushChip(chips, token, '', token, entries)
    index += 1
  }

  flush()
  return presentation(chips, storedLines, unsplittable, entries)
}

function withExtras(section: RestoredSection, presented: SectionPresentation): SectionPresentation {
  const tokens = sectionTokens(section)
  const unsplittable = [...presented.unsplittable]
  const storedLines = [...presented.storedLines]
  const entries = [...presented.entries]
  for (const extra of extraTexts(section)) {
    if (coveredByTokens(extra, tokens)) continue
    pushLine(storedLines, extra, entries)
    if (!extra.includes(' ')) unsplittable.push(extra)
  }
  return presentation(presented.chips, storedLines, unsplittable, entries)
}

export function presentSection(section: RestoredSection): SectionPresentation {
  const title = section.title.trim()
  const tokens = sectionTokens(section)
  if (title === 'Stats' || title === 'Socket Stats') {
    const stats = presentStatsSection(section)
    if (stats.unsplittable) {
      return withExtras(section, {
        chips: [],
        storedLines: stats.sourceLines,
        unsplittable: stats.sourceLines,
        entries: stats.sourceLines.map((text) => ({ kind: 'line', text })),
      })
    }
    return withExtras(section, {
      chips: stats.chips,
      storedLines: stats.storedLines,
      unsplittable: [],
      entries: [
        ...stats.chips.map((chip) => ({ kind: 'chip' as const, chip })),
        ...stats.storedLines.map((text) => ({ kind: 'line' as const, text })),
      ],
    })
  }
  if (title === 'Item Stats') return withExtras(section, presentItemStats(expandNamedAlternatives(tokens, title)))
  if (/^Sockets \(\d+\)$/.test(title)) return withExtras(section, presentSockets(tokens))
  if (title === 'Rebuy from Merchant') return withExtras(section, presentRebuy(tokens))
  if ((title === '' || title === section.collection) && tokens.includes('Health') && tokens.includes('Stamina')) {
    return withExtras(section, presentMountStats(tokens))
  }
  return withExtras(section, presentTokens(tokens, title))
}

export function presentTokenList(tokens: string[], title = ''): SectionPresentation {
  return presentTokens(
    tokens.map((token) => token.trim()).filter(Boolean),
    title,
  )
}
