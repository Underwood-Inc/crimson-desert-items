import { bareStoredPriceToCopper, isBarePrice } from './storedPriceTokens.ts'
import {
  parseMashedRecoverableLink,
  expandShopLabel,
  expandCraftStation,
} from './vendorPresentation.ts'
import {
  presentCraftingRecipeView,
  presentCraftingGuideView,
  presentCraftingTableView,
} from './vendorCraftingPresentation.ts'
import { labeledRecoverablePrices, type RecoverableItemContext } from './recoverablePricing.ts'
import { recoverableSellLabelJustified } from './recoverableTokenScale.ts'
import { sellPriceSectionEntryFromStoredToken } from './sellPricePresentation.ts'
import {
  isProse,
  isStoredPriceToken,
  presentation,
  pushLine,
  pushVendor,
  sectionTokens,
  tokenString,
} from './sectionViewPrimitives.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import type { SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'

function looksLikeSellerShopPair(left: string, right: string): boolean {
  if (!left || !right) return false
  if (isBarePrice(left) || isBarePrice(right)) return false
  return /shop|equipment|vendor|merchant/i.test(right) && !/shop|equipment/i.test(left)
}

export function presentRecoverableSection(
  section: RestoredSection,
  context?: RecoverableItemContext,
): SectionPresentation {
  const tokens = sectionTokens(section)
  const entries: SectionEntry[] = []
  const storedLines: string[] = []
  const sellToken =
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

export function presentCraftingSection(tokens: string[], title: string): SectionPresentation {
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
