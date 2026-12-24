import { bareStoredPriceToCopper, isBarePrice } from './craftingCost.ts'
import { priceDisplayFromCopper } from './currency.ts'
import {
  parseMashedRecoverableLink,
  presentCraftingRecipeView,
  presentCraftingGuideView,
  presentCraftingTableView,
  expandShopLabel,
  expandCraftStation,
} from './vendorPresentation.ts'
import { labeledRecoverablePrices, type RecoverableItemContext } from './recoverablePricing.ts'
import { recoverableSellLabelJustified } from './recoverableTokenScale.ts'
import { presentSoldBySection } from './soldByPresentation.ts'
import { sellPriceSectionEntryFromStoredToken } from './sellPricePresentation.ts'
import { polishSectionPresentation } from './sectionPresentationPolish.ts'
import { humanizeCraftStationLabel } from './presentationCopy.ts'
import { presentStatsSection } from './statsView.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

export interface SectionPresentContext {
  recoverable?: RecoverableItemContext
  scrapedQuotes?: ScrapedPriceQuote[]
  knownSellCopper?: number | null
  sellerReadableShops?: ReadonlyMap<string, string>
  vendorShopAliases?: ReadonlyMap<string, string>
  /** Rich vendor rows from item_vendors_full (requirements + prices). */
  vendorFullLines?: string[]
}

export interface SectionChip {
  label: string
  value: string
  stored: string
  /** When set to price, UI may render the value with coin glyphs. */
  valueKind?: 'price' | 'text'
  valueCopper?: number
}

export type SectionEntry =
  | { kind: 'chip'; chip: SectionChip }
  | { kind: 'line'; text: string }
  | {
      kind: 'vendor'
      seller: string
      shop: string
      priceCopper?: number | null
      priceLabel?: string
      requirement?: string
      prices?: Array<{ label: string; copper: number }>
    }
  | { kind: 'craftTable'; headers: string[]; rows: string[][] }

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
const OBTAIN_QUEST_LABELS = ['Quest', 'Type', 'Qty']
const VENDOR_PRICE_SECTIONS = new Set(['Sold By', 'Vendors', 'Recoverable Items'])
const SUPPRESS_TABLE_EXTRAS_TITLES = new Set(['How to Obtain', 'Rebuy from Merchant', 'Additional Info'])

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

function tokenString(token: string | number): string {
  return typeof token === 'number' ? String(token) : token.trim()
}

function isStoredPriceToken(token: string | number): boolean {
  if (typeof token === 'number') return Number.isFinite(token)
  return isBarePrice(token)
}

function sectionTokens(section: RestoredSection): string[] {
  if (section.lineTokens.length > 0) return section.lineTokens.map((token) => tokenString(token)).filter(Boolean)
  return section.lines.map((line) => line.trim()).filter(Boolean)
}

function coveredByTokens(text: string, tokens: string[]): boolean {
  const needle = compact(text)
  if (!needle) return true
  if (tokens.some((token) => compact(token) === needle)) return true
  return compact(tokens.join('')).includes(needle)
}

function headerIndex(tokens: string[], labels: string[]): number {
  for (let index = 0; index <= tokens.length - labels.length; index += 1) {
    if (labels.every((label, offset) => String(tokens[index + offset] ?? '').trim() === label)) {
      return index
    }
  }
  return -1
}

function normalizedTableHeaders(headers: Array<string | number>): string[] {
  return headers.map((header) => String(header).trim())
}

function obtainTablePriceToCopper(price: string | number): number | null {
  if (typeof price === 'number' && Number.isFinite(price)) {
    const rounded = Math.round(price)
    if (rounded >= 100) return rounded
    return Math.round(rounded * 100)
  }
  return bareStoredPriceToCopper(price)
}

function tableCell(headers: string[], cells: Array<string | number>, column: string): string | number | null {
  const index = headers.indexOf(column)
  if (index < 0 || index >= cells.length) return null
  const cell = cells[index]
  if (cell == null) return null
  return typeof cell === 'number' ? cell : String(cell).trim()
}

function appendObtainTableRows(
  table: RestoredSection['tables'][number],
  chips: SectionChip[],
  entries: SectionEntry[],
) {
  const headers = normalizedTableHeaders(table.headers)
  const hasPrice = headers.includes('Price')
  const hasQty = headers.includes('Qty')
  for (const row of table.rows) {
    const cells = row.cells.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? '').trim()))
    if (hasPrice && headers.includes('Stock')) {
      const store = tableCell(headers, cells, 'Store')
      const location = tableCell(headers, cells, 'Location')
      const stock = tableCell(headers, cells, 'Stock')
      const price = tableCell(headers, cells, 'Price')
      if (store) pushChip(chips, 'Store', String(store), `Store ${store}`, entries)
      if (location) pushChip(chips, 'Location', String(location), `Location ${location}`, entries)
      if (stock != null && stock !== '') {
        pushChip(chips, 'Stock', String(stock), `Stock ${stock}`, entries, 'text')
      }
      if (price != null && price !== '') {
        const copper = obtainTablePriceToCopper(price)
        if (copper != null) {
          const display = priceDisplayFromCopper(copper)
          pushChip(chips, 'Price', display.amountText, `Price ${display.amountText}`, entries, 'price', copper)
        } else {
          pushChip(chips, 'Price', String(price), `Price ${price}`, entries, 'text')
        }
      }
      continue
    }
    if (hasQty) {
      const quest = tableCell(headers, cells, 'Quest')
      const type = tableCell(headers, cells, 'Type')
      const qty = tableCell(headers, cells, 'Qty')
      if (quest) pushChip(chips, 'Quest', String(quest), `Quest ${quest}`, entries, 'text')
      if (type) pushChip(chips, 'Type', String(type), `Type ${type}`, entries, 'text')
      if (qty != null && qty !== '') {
        pushChip(chips, 'Qty', String(qty), `Qty ${qty}`, entries, 'text')
      }
    }
  }
}

function obtainSectionAnchor(tokens: string[], tables: RestoredSection['tables']): number {
  const anchors: number[] = []
  for (const table of tables) {
    const headers = normalizedTableHeaders(table.headers)
    if (headers.includes('Price')) {
      const vendorStart = headerIndex(tokens, REBUY_LABELS)
      if (vendorStart >= 0) anchors.push(vendorStart)
    }
    if (headers.includes('Quest') && headers.includes('Qty')) {
      const questStart = headerIndex(tokens, OBTAIN_QUEST_LABELS)
      if (questStart >= 0) anchors.push(questStart)
    }
  }
  return anchors.length > 0 ? Math.min(...anchors) : tokens.length
}

function presentHowToObtainSection(section: RestoredSection): SectionPresentation {
  const tokens = sectionTokens(section)
  const vendorStart = headerIndex(tokens, REBUY_LABELS)
  const anchor =
    section.tables.length > 0 ? obtainSectionAnchor(tokens, section.tables) : vendorStart >= 0 ? vendorStart : tokens.length
  const intro =
    anchor > 0 ? presentTokens(tokens.slice(0, anchor), 'How to Obtain') : presentation([], [], [], [])
  const chips = [...intro.chips]
  const storedLines = [...intro.storedLines]
  const unsplittable = [...intro.unsplittable]
  const entries = [...intro.entries]

  if (section.tables.length > 0) {
    for (const table of section.tables) appendObtainTableRows(table, chips, entries)
    if (vendorStart > 0 && tokens[vendorStart - 1]?.trim() === 'Buy from Merchant') {
      pushLine(storedLines, 'Buy from Merchant', entries)
    }
  } else if (vendorStart >= 0) {
    const tail = presentRebuy(tokens.slice(vendorStart))
    chips.push(...tail.chips)
    storedLines.push(...tail.storedLines)
    entries.push(...tail.entries)
  } else if (anchor < tokens.length) {
    const tail = presentTokens(tokens.slice(anchor), 'How to Obtain')
    chips.push(...tail.chips)
    storedLines.push(...tail.storedLines)
    unsplittable.push(...tail.unsplittable)
    entries.push(...tail.entries)
  }

  return presentation(chips, storedLines, unsplittable, entries)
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
  for (const link of section.links) if (link.trim()) extras.push(link.trim())
  return extras
}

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

function pushVendor(
  entries: SectionEntry[],
  seller: string,
  shop: string,
  priceCopper?: number | null,
  priceLabel?: string,
  prices?: Array<{ label: string; copper: number }>,
) {
  entries.push({ kind: 'vendor', seller, shop, priceCopper, priceLabel, prices })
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

function presentRecoverableSection(
  section: RestoredSection,
  context?: RecoverableItemContext,
): SectionPresentation {
  const tokens = sectionTokens(section)
  const entries: SectionEntry[] = []
  const storedLines: string[] = []
  let sellToken =
    context != null
      ? section.lineTokens.find((token) => {
          if (typeof token === 'number') {
            return context.knownSellCopper != null && Math.round(token) === context.knownSellCopper
          }
          return recoverableSellLabelJustified(token.trim(), context.knownSellCopper)
        })
      : undefined
  let index = 0
  while (index < tokens.length && isProse(tokens[index] ?? '')) {
    pushLine(storedLines, tokens[index] ?? '', entries)
    index += 1
  }
  let sellAttached = false
  const rawTokens = section.lineTokens.length > 0 ? section.lineTokens : tokens
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    const afterRaw = rawTokens[index + 2]
    const after = tokenString(afterRaw ?? '')
    if (token && next && isStoredPriceToken(afterRaw ?? '') && !isBarePrice(token) && !isBarePrice(next)) {
      const shop = expandShopLabel(next, next)
      const prices =
        context != null
          ? labeledRecoverablePrices(shop, afterRaw ?? after, context)
          : [{ label: 'Buyback price', copper: bareStoredPriceToCopper(afterRaw ?? after) ?? 0 }]
      const sellCopper = sellToken ? bareStoredPriceToCopper(sellToken) : null
      const withSell =
        sellCopper != null && !sellAttached
          ? [{ label: 'Sell price', copper: sellCopper }, ...prices]
          : prices
      if (sellCopper != null && !sellAttached) sellAttached = true
      pushVendor(entries, token, shop, undefined, undefined, withSell)
      index += 3
      continue
    }
    if (looksLikeSellerShopPair(token, next)) {
      pushVendor(entries, token, expandShopLabel(next, next))
      index += 2
      continue
    }
    pushLine(storedLines, token, entries)
    index += 1
  }
  const rowFromTokens = entries.some((entry) => entry.kind === 'vendor' && (entry.prices?.length ?? 0) > 0)
  for (const link of section.links ?? []) {
    if (rowFromTokens) continue
    const parsed = parseMashedRecoverableLink(link)
    if (!parsed) continue
    const shop = parsed.shop
    const prices =
      context != null && parsed.priceText
        ? labeledRecoverablePrices(shop, parsed.priceText, context)
        : parsed.priceText
          ? [{ label: 'Sell price', copper: bareStoredPriceToCopper(parsed.priceText) ?? 0 }]
          : []
    pushVendor(entries, parsed.seller, shop, undefined, undefined, prices)
  }
  if (sellToken && !sellAttached) {
    entries.push(sellPriceSectionEntryFromStoredToken(sellToken))
  }
  return presentation([], storedLines, [], entries)
}

function looksLikeSellerShopPair(left: string, right: string): boolean {
  if (!left || !right) return false
  if (isBarePrice(left) || isBarePrice(right)) return false
  return /shop|equipment|vendor|merchant/i.test(right) && !/shop|equipment/i.test(left)
}

function trimDuplicateCraftingTokens(tokens: string[]): string[] {
  let end = tokens.length
  const recipeIdx = tokens.findIndex((token, index) => index > 8 && token === 'Recipe')
  if (recipeIdx > 0) end = Math.min(end, recipeIdx)
  const anyIdx = tokens.indexOf('Any')
  if (anyIdx >= 0) {
    let index = anyIdx + 4
    while (index < tokens.length) {
      const token = tokens[index] ?? ''
      if (token === 'Materials' || token === 'Recipe' || token === 'Qty' || token === 'Crafting Station') {
        end = Math.min(end, index)
        break
      }
      index += 1
    }
  }
  const firstMaterials = tokens.indexOf('Materials')
  const secondMaterials =
    firstMaterials >= 0 ? tokens.indexOf('Materials', firstMaterials + 1) : -1
  if (secondMaterials > 0) end = Math.min(end, secondMaterials)
  return tokens.slice(0, end)
}

function presentCraftingSection(tokens: string[], title: string): SectionPresentation {
  const cleaned = trimDuplicateCraftingTokens(tokens)
  const view =
    cleaned.includes('Qty') && cleaned.includes('Alternatives') && !cleaned.includes('Any')
      ? presentCraftingTableView(cleaned)
      : cleaned.includes('Any') || cleaned.includes('Crafted at')
        ? presentCraftingRecipeView(cleaned)
        : title === 'Crafting' && !cleaned.includes('Crafted at')
          ? presentCraftingGuideView(cleaned)
          : presentCraftingRecipeView(cleaned)
  const entries: SectionEntry[] = []
  const storedLines: string[] = []
  const intro = view.introLines.filter(
    (line, index, all) => line.trim() && all.indexOf(line) === index && line !== 'Materials',
  )
  for (const line of intro) pushLine(storedLines, line, entries)
  const stationLabel = view.station ? expandCraftStation(view.station) : null
  if (stationLabel) pushLine(storedLines, `Crafted at ${stationLabel}`, entries)
  if (view.materials.length > 0 || view.alternativeGroups.length > 0) {
    const tableRows: Array<{ material: string; qty: string; alts: string }> = []
    for (const line of view.materials) {
      const parts = line.match(/^(\d+)\s*×\s*(.+)$/)
      tableRows.push({
        material: parts?.[2] ?? line,
        qty: parts?.[1] ?? '—',
        alts: '—',
      })
    }
    for (const group of view.alternativeGroups) {
      tableRows.push({
        material: group.groupName,
        qty: group.quantityText,
        alts: group.optionNames.join(', '),
      })
    }
    if (tableRows.length > 0) {
      entries.push({
        kind: 'craftTable',
        headers: ['Material', 'Qty', 'Alternatives'],
        rows: tableRows.map((row) => [row.material, row.qty, row.alts]),
      })
    } else {
      for (const line of view.materials) pushLine(storedLines, line, entries)
    }
  }
  return presentation([], storedLines, [], entries)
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

function presentMountStats(tokens: string[]): SectionPresentation {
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
  pushChip(chips, 'Stock', stock, `Stock ${stock}`, entries, 'text')
  const priceCopper = bareStoredPriceToCopper(price)
  if (priceCopper != null) {
    const display = priceDisplayFromCopper(priceCopper)
    pushChip(chips, 'Price', display.amountText, `Price ${display.amountText}`, entries, 'price', priceCopper)
  } else {
    pushChip(chips, 'Price', price, `Price ${price}`, entries, 'price')
  }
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
  if (title === 'Item Stats') return finishSection(section, presentItemStats(expandNamedAlternatives(tokens, title)))
  if (/^Sockets \(\d+\)$/.test(title)) return finishSection(section, presentSockets(tokens))
  if (title === 'How to Obtain') return finishSection(section, presentHowToObtainSection(section))
  if (title === 'Rebuy from Merchant') return finishSection(section, presentRebuy(tokens))
  if (title === 'Sold By' || title === 'Vendors') {
    return finishSection(section, presentVendorSection(section, tokens, context))
  }
  if (title === 'Recoverable Items') {
    return finishSection(section, presentRecoverableSection(section, context?.recoverable))
  }
  if (CRAFTING_TITLES.has(title) || title === 'Crafting Recipe') {
    return finishSection(section, presentCraftingSection(tokens, title))
  }
  if (title === 'Locations' || title === 'Map Points') {
    return finishSection(section, presentLocationList(tokens))
  }
  if (title === 'Location') {
    return finishSection(section, presentLocationList(tokens))
  }
  if ((title === '' || title === section.collection) && tokens.includes('Health') && tokens.includes('Stamina')) {
    return finishSection(section, presentMountStats(tokens))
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
