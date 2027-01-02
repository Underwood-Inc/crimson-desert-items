import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { priceDisplayFromCopper } from './currency.ts'
import { expandCraftStation, parseMashedRecoverableLink } from './vendorPresentation.ts'
import { presentSoldBySection } from './soldByPresentation.ts'
import { polishSectionPresentation } from './sectionPresentationPolish.ts'
import { humanizeCraftStationLabel } from './presentationCopy.ts'
import { presentStatsSection } from './statsView.ts'
import { looksLikeMash, presentItemStats, presentMountStats } from './sectionViewStats.ts'
import { presentHowToObtainSection, presentRebuy } from './sectionViewObtain.ts'
import { presentCraftingSection, presentRecoverableSection } from './sectionViewRecoverable.ts'
import {
  CHANCE_TOKEN,
  PLACE_TOKEN,
  PLUS_TOKEN,
  isFactToken,
  isProse,
  isQuantity,
  isValue,
  isStoredPriceToken,
  presentation,
  pushChip,
  pushLine,
  sectionTokens,
  words,
} from './sectionViewPrimitives.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'

export type {
  SectionChip,
  SectionEntry,
  SectionPresentation,
  SectionPresentContext,
} from './sectionPresentationTypes.ts'

import type { SectionChip, SectionEntry, SectionPresentation, SectionPresentContext } from './sectionPresentationTypes.ts'
import {
  isCompactPairListSectionTitle,
  isFoodTrustSectionTitle,
  isNpcTrustSectionTitle,
  presentCompactPairListSection,
  presentNpcTrustRewardSection,
} from './compactListPresentation.ts'
import { presentFoodTrustSection } from './foodTrustPresentation.ts'
import {
  isDispatchSectionTitle,
  presentDispatchOperationsSection,
} from './dispatchOperationsPresentation.ts'

const PET_SLOTS = new Set(['Helm', 'Armor', 'Accessory'])
const PAIR_LABELS = new Set([
  'Crafted at',
  'Required to Learn',
  'Required Blueprint',
  'Crafting Station',
  'Cooldown',
  'Required Quest',
])
const QUANTITY_THEN_NAME = new Set(['Crafting Recipes'])
const CRAFTING_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])
const SOCKET_STAT_LABELS = new Set(['Attack', 'Attack Speed', 'Critical Rate', 'Defense', 'Movement Speed'])
const VENDOR_PRICE_SECTIONS = new Set(['Sold By', 'Vendors', 'Recoverable Items'])
const SUPPRESS_TABLE_EXTRAS_TITLES = new Set(['How to Obtain', 'Rebuy from Merchant', 'Additional Info'])

function compact(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase()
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


function coveredByTokens(text: string, tokens: string[]): boolean {
  const needle = compact(text)
  if (!needle) return true
  if (tokens.some((token) => compact(token) === needle)) return true
  return compact(tokens.join('')).includes(needle)
}


function extrasForSection(section: RestoredSection): string[] {
  const title = section.title.trim()
  if (SUPPRESS_TABLE_EXTRAS_TITLES.has(title) && section.tables.length > 0) {
    return section.links.map((link) => link.trim()).filter(Boolean)
  }
  return extraTexts(section)
}

function extraTexts(section: RestoredSection): string[] {
  const extras: string[] = []
  for (const table of section.tables) {
    for (const header of table.headers) if (header.trim()) extras.push(header.trim())
    for (const row of table.rows) {
      for (const cell of row.cells) {
        const text = typeof cell === 'number' ? String(cell) : cell.trim()
        if (text) extras.push(text)
      }
    }
  }
  for (const link of section.links) {
    const trimmed = link.trim()
    if (!trimmed) continue
    if (isFoodTrustSectionTitle(section.title.trim()) && /^favorite:\d+$/.test(trimmed)) continue
    extras.push(trimmed)
  }
  return extras
}


function soldByExtraLines(section: RestoredSection, tokens: string[]): string[] {
  if (section.lineTokens.length === 0) {
    return section.lines.map((line) => line.trim()).filter(Boolean)
  }
  const tokenCompact = tokens.join('').replace(/\s+/g, '')
  return section.lines
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false
      if (tokens.includes(line)) return false
      if (line.replace(/\s+/g, '') === tokenCompact) return false
      if (/Street Vendor(?:Southern|Northern|Desert)\s+Street Vendor/i.test(line.replace(/\s+/g, ''))) {
        return false
      }
      return true
    })
}

function presentVendorSection(
  section: RestoredSection,
  tokens: string[],
  context?: SectionPresentContext,
): SectionPresentation {
  const extraLines = soldByExtraLines(section, tokens)
  return presentSoldBySection(
    tokens,
    context?.scrapedQuotes ?? [],
    context?.knownSellCopper ?? null,
    extraLines,
    context?.sellerReadableShops,
    context?.vendorShopAliases,
    context?.vendorFullLines,
  )
}


function presentLocationList(tokens: string[]): SectionPresentation {
  const entries: SectionEntry[] = []
  const storedLines: string[] = []
  const parts = tokens.filter((token) => {
    const text = token.trim()
    return text && !/^Show 0 more$/i.test(text)
  })
  for (const part of parts) pushLine(storedLines, part, entries)
  return presentation([], storedLines, [], entries)
}

function attachBareVendorPrice(
  chips: SectionChip[],
  entries: SectionEntry[],
  priceToken: string | number,
): boolean {
  const last = chips[chips.length - 1]
  if (!last || last.value) return false
  const copper = bareStoredPriceToCopper(priceToken)
  if (copper != null) {
    const display = priceDisplayFromCopper(copper)
    last.value = display.amountText
    last.valueCopper = copper
    last.stored = `${last.label} ${display.amountText}`
  } else {
    last.value = typeof priceToken === 'number' ? String(priceToken) : priceToken
    last.stored = `${last.label} ${last.value}`
  }
  last.valueKind = 'price'
  const lastEntry = entries[entries.length - 1]
  if (lastEntry?.kind === 'chip') lastEntry.chip = last
  return true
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


function presentSockets(tokens: string[]): SectionPresentation {
  const storedLines: string[] = []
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
    pushLine(storedLines, stored, entries)
    index = cursor
  }
  return presentation([], storedLines, [], entries)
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

    if (VENDOR_PRICE_SECTIONS.has(title) && isStoredPriceToken(token)) {
      if (attachBareVendorPrice(chips, entries, token)) {
        const last = chips[chips.length - 1]
        if (last) last.valueKind = 'price'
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
      const value =
        token === 'Crafted at'
          ? humanizeCraftStationLabel(expandCraftStation(next) ?? next)
          : next
      pushLine(storedLines, `${token}: ${value}`, entries)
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
      pushLine(storedLines, `${token}: ${extras.join(' ')}`, entries)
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

    if (title !== 'Item Stats' && isName(token) && !PAIR_LABELS.has(token)) {
      pushLine(storedLines, token, entries)
    } else {
      pushChip(chips, token, '', token, entries)
    }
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
  const recoverableHasPricedVendor = presented.entries.some(
    (entry) => entry.kind === 'vendor' && (entry.prices?.length ?? 0) > 0,
  )
  for (const extra of extrasForSection(section)) {
    if (coveredByTokens(extra, tokens)) continue
    if (
      section.title.trim() === 'Recoverable Items' &&
      recoverableHasPricedVendor &&
      parseMashedRecoverableLink(extra)
    ) {
      continue
    }
    pushLine(storedLines, extra, entries)
    if (!extra.includes(' ')) unsplittable.push(extra)
  }
  return presentation(presented.chips, storedLines, unsplittable, entries)
}

function finishSection(section: RestoredSection, presented: SectionPresentation): SectionPresentation {
  return polishSectionPresentation(withExtras(section, presented))
}

export function presentSection(section: RestoredSection, context?: SectionPresentContext): SectionPresentation {
  const title = section.title.trim()
  const tokens = sectionTokens(section)
  if (title === 'Stats' || title === 'Socket Stats') {
    const stats = presentStatsSection(section)
    if (stats.unsplittable) {
      return finishSection(section, {
        chips: [],
        storedLines: stats.sourceLines,
        unsplittable: stats.sourceLines,
        entries: stats.sourceLines.map((text) => ({ kind: 'line', text })),
      })
    }
    return finishSection(section, {
      chips: [],
      storedLines: stats.storedLines,
      unsplittable: [],
      entries: [
        ...stats.chips.map((chip) => ({
          kind: 'line' as const,
          text: chip.value ? `${chip.label}: ${chip.value}` : chip.label,
        })),
        ...stats.storedLines.map((text) => ({ kind: 'line' as const, text })),
      ],
    })
  }
  if (title === 'Item Stats') {
    return finishSection(
      section,
      presentItemStats(expandNamedAlternatives(tokens, title), isProse, isName, isValue),
    )
  }
  if (/^Sockets \(\d+\)$/.test(title)) return finishSection(section, presentSockets(tokens))
  if (title === 'How to Obtain') return finishSection(section, presentHowToObtainSection(section, presentTokens))
  if (title === 'Rebuy from Merchant') return finishSection(section, presentRebuy(tokens, presentTokens))
  if (title === 'Sold By' || title === 'Vendors') {
    return finishSection(section, presentVendorSection(section, tokens, context))
  }
  if (title === 'Recoverable Items') {
    return finishSection(section, presentRecoverableSection(section, context?.recoverable))
  }
  if (CRAFTING_TITLES.has(title) || title === 'Crafting Recipe') {
    return finishSection(section, presentCraftingSection(tokens, title))
  }
  if (isFoodTrustSectionTitle(title)) {
    return polishSectionPresentation(
      presentFoodTrustSection(tokens, section.links ?? [], section.foodTrustHeaderFavorite),
    )
  }
  if (isNpcTrustSectionTitle(title)) {
    return polishSectionPresentation(presentNpcTrustRewardSection(tokens))
  }
  if (isDispatchSectionTitle(title)) {
    return polishSectionPresentation(presentDispatchOperationsSection(tokens))
  }
  if (isCompactPairListSectionTitle(title)) {
    return polishSectionPresentation(presentCompactPairListSection(tokens, title))
  }
  if (title === 'Locations' || title === 'Map Points') {
    return finishSection(section, presentLocationList(tokens))
  }
  if (title === 'Location') {
    return finishSection(section, presentLocationList(tokens))
  }
  if ((title === '' || title === section.collection) && tokens.includes('Health') && tokens.includes('Stamina')) {
    return finishSection(section, presentMountStats(tokens, isName))
  }
  return finishSection(section, presentTokens(tokens, title))
}

export function presentTokenList(
  tokens: string[],
  title = '',
  context?: SectionPresentContext,
): SectionPresentation {
  const cleaned = tokens.map((token) => token.trim()).filter(Boolean)
  if (title === 'Sold By' || title === 'Vendors') {
    return polishSectionPresentation(
      presentSoldBySection(
        cleaned,
        context?.scrapedQuotes ?? [],
        context?.knownSellCopper ?? null,
        [],
        context?.sellerReadableShops,
        context?.vendorShopAliases,
        context?.vendorFullLines,
      ),
    )
  }
  return polishSectionPresentation(presentTokens(cleaned, title))
}

