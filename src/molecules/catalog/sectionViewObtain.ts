import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { priceDisplayFromCopper } from './currency.ts'
import {
  REBUY_LABELS,
  headerIndex,
  isProse,
  joinStoredFragments,
  presentation,
  pushChip,
  pushLine,
  sectionTokens,
} from './sectionViewPrimitives.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import type { SectionChip, SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'

const OBTAIN_QUEST_LABELS = ['Quest', 'Type', 'Qty']

type PresentTokensFn = (rawTokens: string[], title?: string) => SectionPresentation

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

export function presentRebuy(tokens: string[], presentTokens: PresentTokensFn): SectionPresentation {
  const chips: SectionChip[] = []
  const storedLines: string[] = []
  const entries: SectionEntry[] = []
  const priceIndex = tokens.indexOf('Price')
  const headerStart = tokens.indexOf('Store')
  if (
    headerStart < 0 ||
    priceIndex !== headerStart + 3 ||
    tokens.slice(headerStart, headerStart + 4).join('|') !== REBUY_LABELS.join('|')
  ) {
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

export function presentHowToObtainSection(
  section: RestoredSection,
  presentTokens: PresentTokensFn,
): SectionPresentation {
  const tokens = sectionTokens(section)
  const vendorStart = headerIndex(tokens, REBUY_LABELS)
  const anchor =
    section.tables.length > 0
      ? obtainSectionAnchor(tokens, section.tables)
      : vendorStart >= 0
        ? vendorStart
        : tokens.length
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
    const tail = presentRebuy(tokens.slice(vendorStart), presentTokens)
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
