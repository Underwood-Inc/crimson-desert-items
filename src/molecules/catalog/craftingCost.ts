import { dedupeListedQuotes } from './dedupeListedQuotes.ts'
import { toCopper } from './currency.ts'
import { soldBySectionTokenToCopper } from './priceCopper.ts'

import type {
  CraftingAlternativeSource,
  CraftingCatalogInput,
  CraftingItemPrice,
  ScrapedPriceQuote,
  VendorPriceQuote,
} from '../../atoms/craftingCatalog.ts'

export interface ParsedMaterial {
  kind: 'material'
  quantity: number
  quantityText: string
  name: string
}

export interface ParsedAlternativeGroup {
  kind: 'alternatives'
  quantity: number
  quantityText: string
  groupName: string
  names: string[]
}

export type ParsedIngredient = ParsedMaterial | ParsedAlternativeGroup

export interface ParsedRecipe {
  itemId: string
  title: string
  station: string | null
  ingredients: ParsedIngredient[]
  storedTokens: Array<string | number>
  parseComplete: boolean
  storedCopies: number
}

export type CostBasis = 'vendor' | 'buy' | 'craft' | 'unknown'

export interface MaterialCostLine {
  name: string
  quantity: number
  quantityText: string
  itemIds: string[]
  buyPriceText: number | null
  buyUnit: number | null
  vendorUnit: number | null
  vendorQuotes: VendorPriceQuote[]
  copperVendorUnit: number | null
  copperVendorQuotes: ScrapedPriceQuote[]
  listedQuotes: ScrapedPriceQuote[]
  sellPriceText: number | null
  sellUnit: number | null
  sellCopper: number | null
  silverBase: number | null
  silverMax: number | null
  craftUnit: number | null
  unitCost: number | null
  lineCost: number | null
  basis: CostBasis
  craftable: boolean
  note: string
  nested: CraftCostResult | null
}

export interface AlternativeCostLine {
  groupName: string
  quantity: number
  quantityText: string
  options: MaterialCostLine[]
  lineCost: number | null
  chosenName: string | null
  complete: boolean
  note: string
}

export interface CraftCostResult {
  itemId: string
  complete: boolean
  cost: number | null
  note: string
  materials: MaterialCostLine[]
  groups: AlternativeCostLine[]
}

export interface CraftProfitRow {
  itemId: string
  name: string
  icon: string | null
  recipes: ParsedRecipe[]
  sellPriceText: number | null
  sellValue: number | null
  sellCopper: number | null
  vendorUnit: number | null
  vendorQuotes: VendorPriceQuote[]
  copperVendorQuotes: ScrapedPriceQuote[]
  listedQuotes: ScrapedPriceQuote[]
  scrapedQuotes: ScrapedPriceQuote[]
  cannotSell: boolean
  silverBase: number | null
  silverMax: number | null
  craftCost: number | null
  craftCostCopper: number | null
  profit: number | null
  profitCopper: number | null
  complete: boolean
  status: string
  detail: CraftCostResult | null
  recipeDetails: CraftCostResult[]
}

const RECIPE_STOP = new Set(['Required to Learn', 'Required Blueprint', 'Crafting Station'])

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

function parseQuantity(text: string): number | null {
  const trimmed = text.trim()
  const plain = trimmed.match(/^(\d+)$/)
  if (plain) return Number(plain[1])
  const prefixed = trimmed.match(/^x(\d+)$/i)
  if (prefixed) return Number(prefixed[1])
  return null
}

function splitAlternativeNames(text: string): string[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

function matchingAlternatives(
  itemId: string,
  groupName: string,
  quantityText: string,
  alternatives: CraftingAlternativeSource[],
): string[] | null {
  const match = alternatives.find(
    (entry) =>
      entry.itemId === itemId &&
      entry.groupName === groupName &&
      (entry.quantity == null || entry.quantity === quantityText),
  )
  return match && match.names.length > 0 ? match.names : null
}

export function parseCraftingRecipeTokens(
  itemId: string,
  title: string,
  tokens: Array<string | number>,
  alternatives: CraftingAlternativeSource[] = [],
): ParsedRecipe {
  const normalizedTokens = tokens.map((token) => (typeof token === 'number' ? String(token) : token))
  const ingredients: ParsedIngredient[] = []
  let station: string | null = null
  let parseComplete = true
  let index = 0

  if (normalizedTokens[0] === 'Crafted at' && normalizedTokens[1]) {
    station = normalizedTokens[1]
    index = 2
  }

  const materialsAt = normalizedTokens.indexOf('Materials', index)
  if (materialsAt < 0) {
    return {
      itemId,
      title,
      station,
      ingredients,
      storedTokens: tokens,
      parseComplete: false,
      storedCopies: 1,
    }
  }

  index = materialsAt + 1
  while (index < normalizedTokens.length) {
    const token = normalizedTokens[index] ?? ''
    if (RECIPE_STOP.has(token)) break

    if (token === 'Any') {
      const quantityText = normalizedTokens[index + 1] ?? ''
      const quantity = parseQuantity(quantityText)
      const groupName = normalizedTokens[index + 2] ?? ''
      const listed = normalizedTokens[index + 3] ?? ''
      if (quantity == null || !groupName || !listed || RECIPE_STOP.has(listed) || listed === 'Any') {
        parseComplete = false
        break
      }
      const names =
        matchingAlternatives(itemId, groupName, quantityText, alternatives) ??
        splitAlternativeNames(listed)
      ingredients.push({
        kind: 'alternatives',
        quantity,
        quantityText,
        groupName,
        names,
      })
      index += 4
      continue
    }

    const quantity = parseQuantity(token)
    const name = normalizedTokens[index + 1] ?? ''
    if (quantity != null && name && name !== 'Any' && !RECIPE_STOP.has(name) && parseQuantity(name) == null) {
      ingredients.push({
        kind: 'material',
        quantity,
        quantityText: token,
        name,
      })
      index += 2
      continue
    }

    const nextToken = normalizedTokens[index + 1]
    const trailingQuantity = nextToken ? parseQuantity(nextToken) : null
    if (token && trailingQuantity != null && nextToken) {
      ingredients.push({
        kind: 'material',
        quantity: trailingQuantity,
        quantityText: String(nextToken),
        name: token,
      })
      index += 2
      continue
    }

    parseComplete = false
    break
  }

  if (ingredients.length === 0) parseComplete = false

  return {
    itemId,
    title,
    station,
    ingredients,
    storedTokens: tokens,
    parseComplete,
    storedCopies: 1,
  }
}

function recipeKey(recipe: ParsedRecipe): string {
  return recipe.storedTokens.join('\u0001')
}

export function collectRecipes(input: CraftingCatalogInput): Map<string, ParsedRecipe[]> {
  const byItem = new Map<string, ParsedRecipe[]>()
  const preferred = input.recipes.filter((recipe) => recipe.title === 'Crafting Recipes')
  const fallbackIds = new Set(
    input.recipes
      .filter((recipe) => recipe.title === 'Crafting Recipes')
      .map((recipe) => recipe.itemId),
  )
  const sources = [
    ...preferred,
    ...input.recipes.filter(
      (recipe) => recipe.title === 'Crafting' && !fallbackIds.has(recipe.itemId),
    ),
  ]

  for (const source of sources) {
    const parsed = parseCraftingRecipeTokens(
      source.itemId,
      source.title,
      source.tokens,
      input.alternatives,
    )
    const list = byItem.get(source.itemId) ?? []
    const existing = list.find((recipe) => recipeKey(recipe) === recipeKey(parsed))
    if (existing) {
      existing.storedCopies += 1
    } else {
      list.push(parsed)
    }
    byItem.set(source.itemId, list)
  }
  return byItem
}

/** Same display name, different catalog rows — prefer the one with vendor/scraped purchase data. */
const CRAFT_MATERIAL_ID_PREFERENCE = new Map([
  ['Cogwheel', 'miscellaneous-cogwheel'],
  ['Lubricant', 'miscellaneous-lubricant'],
  ['Small Battery', 'miscellaneous-small-battery'],
])

function narrowCraftMaterialMatches(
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

function indexItems(items: CraftingItemPrice[]): Map<string, CraftingItemPrice[]> {
  const byName = new Map<string, CraftingItemPrice[]>()
  for (const item of items) {
    const key = item.name
    const list = byName.get(key) ?? []
    list.push(item)
    byName.set(key, list)
  }
  return byName
}

function sharedBuy(matches: CraftingItemPrice[]): { text: number | null; value: number | null; note: string } {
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

function sharedSell(matches: CraftingItemPrice[]): { text: string | null; value: number | null } {
  if (matches.length !== 1 || !matches[0] || matches[0].cannotSell) {
    return { text: null, value: null }
  }
  const sell = matches[0].sellPrice
  return {
    text: sell == null ? null : String(sell),
    value: parseStoredPrice(sell),
  }
}

function sharedVendor(matches: CraftingItemPrice[]): {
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

function listedCopperAmountsForItem(item: CraftingItemPrice): number[] {
  return (item.scrapedQuotes ?? [])
    .filter((quote) => quote.kind === 'listed')
    .map((quote) => toCopper(quote.value, quote.currency))
}

/** th.gl item-page listed copper when the item has no named vendor rows (material list price). */
function sharedListedCopper(matches: CraftingItemPrice[]): number | null {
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

function sharedCopperVendor(matches: CraftingItemPrice[]): {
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

function sharedBuyCopper(matches: CraftingItemPrice[]): number | null {
  if (matches.length === 0) return null
  const values = matches.map((item) => bareStoredPriceToCopper(item.buyPrice))
  if (values.some((value) => value == null)) return null
  const first = values[0] ?? null
  if (values.some((value) => value !== first)) return null
  return first
}

function sharedCopperSell(matches: CraftingItemPrice[]): number | null {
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

function sharedSilver(matches: CraftingItemPrice[]): { base: number | null; max: number | null } {
  if (matches.length !== 1 || !matches[0] || matches[0].silverBase == null) {
    return { base: null, max: null }
  }
  return { base: matches[0].silverBase, max: matches[0].silverMax }
}

function chooseUnitCost(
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

export function buildCraftProfitRows(input: CraftingCatalogInput): CraftProfitRow[] {
  const itemsById = new Map(input.items.map((item) => [item.id, item]))
  const itemsByName = indexItems(input.items)
  const recipesByItem = collectRecipes(input)
  const craftMemo = new Map<string, CraftCostResult>()

  const craftCostForItem = (itemId: string, stack: string[]): CraftCostResult => {
    const cached = craftMemo.get(itemId)
    if (cached && stack.length === 0) return cached
    if (stack.includes(itemId)) {
      return {
        itemId,
        complete: false,
        cost: null,
        note: 'Recipe loop',
        materials: [],
        groups: [],
      }
    }
    const recipes = recipesByItem.get(itemId) ?? []
    if (recipes.length === 0) {
      return {
        itemId,
        complete: false,
        cost: null,
        note: 'No stored crafting recipe',
        materials: [],
        groups: [],
      }
    }

    const nextStack = [...stack, itemId]
    const evaluated = recipes.map((recipe) => evaluateRecipe(recipe, nextStack))
    const complete = evaluated.filter((entry) => entry.complete && entry.cost != null)
    const best = complete.sort((left, right) => (left.cost ?? 0) - (right.cost ?? 0))[0]
    const chosen = best ?? evaluated[0]
    const result: CraftCostResult = chosen ?? {
      itemId,
      complete: false,
      cost: null,
      note: 'Price unknown',
      materials: [],
      groups: [],
    }
    if (stack.length === 0) craftMemo.set(itemId, result)
    return result
  }

  const materialLine = (
    name: string,
    quantity: number,
    quantityText: string,
    stack: string[],
  ): MaterialCostLine => {
    const matches = narrowCraftMaterialMatches(name, itemsByName.get(name) ?? [])
    const buy = sharedBuy(matches)
    const vendor = sharedVendor(matches)
    const copperVendor = sharedCopperVendor(matches)
    const sell = sharedSell(matches)
    const sellCopper = sharedCopperSell(matches)
    const silver = sharedSilver(matches)
    let purchaseUnit = copperVendor.unit
    let usedListedFallback = false
    if (purchaseUnit == null) {
      const listedUnit = sharedListedCopper(matches)
      if (listedUnit != null) {
        purchaseUnit = listedUnit
        usedListedFallback = true
      }
    }
    if (purchaseUnit == null) {
      purchaseUnit = sharedBuyCopper(matches)
    }
    const usedBuyFallback =
      !usedListedFallback &&
      copperVendor.unit == null &&
      purchaseUnit != null &&
      sharedBuyCopper(matches) === purchaseUnit
    const craftableMatches = matches.filter((item) => (recipesByItem.get(item.id) ?? []).length > 0)
    let craftUnit: number | null = null
    let nested: CraftCostResult | null = null
    let craftNote = ''
    if (craftableMatches.length === 1 && craftableMatches[0]) {
      nested = craftCostForItem(craftableMatches[0].id, stack)
      craftUnit = nested.complete ? nested.cost : null
      if (!nested.complete) craftNote = nested.note
    } else if (craftableMatches.length > 1) {
      const nestedResults = craftableMatches.map((item) => craftCostForItem(item.id, stack))
      const completeCosts = nestedResults
        .filter((entry) => entry.complete && entry.cost != null)
        .map((entry) => entry.cost as number)
      if (
        completeCosts.length === nestedResults.length &&
        completeCosts.every((cost) => cost === completeCosts[0])
      ) {
        craftUnit = completeCosts[0] ?? null
        nested = nestedResults[0] ?? null
      } else {
        craftNote = 'Craft cost unknown because several craftable items share this name.'
        nested = nestedResults[0] ?? null
      }
    }

    const chosen = chooseUnitCost(purchaseUnit, craftUnit)
    const basis =
      chosen.basis === 'unknown'
        ? chosen.basis
        : usedListedFallback
          ? 'buy'
          : usedBuyFallback
            ? 'buy'
            : chosen.basis
    const note =
      chosen.basis === 'unknown'
        ? vendor.note || buy.note || craftNote || 'Price unknown'
        : usedListedFallback
          ? 'th.gl listed purchase price (no vendor rows)'
          : usedBuyFallback
            ? 'Buy price'
            : chosen.note
    return {
      name,
      quantity,
      quantityText,
      itemIds: matches.map((item) => item.id),
      buyPriceText: buy.text,
      buyUnit: buy.value,
      vendorUnit: vendor.unit,
      vendorQuotes: vendor.quotes,
      copperVendorUnit: copperVendor.unit,
      copperVendorQuotes: copperVendor.quotes,
      listedQuotes: dedupeListedQuotes(
        matches.flatMap((item) => (item.scrapedQuotes ?? []).filter((quote) => quote.kind === 'listed')),
      ),
      sellPriceText: sell.value,
      sellUnit: sell.value,
      sellCopper,
      silverBase: silver.base,
      silverMax: silver.max,
      craftUnit,
      unitCost: chosen.unitCost,
      lineCost: chosen.unitCost == null ? null : chosen.unitCost * quantity,
      basis,
      craftable: craftableMatches.length > 0,
      note,
      nested,
    }
  }

  const evaluateRecipe = (recipe: ParsedRecipe, stack: string[]): CraftCostResult => {
    const materials: MaterialCostLine[] = []
    const groups: AlternativeCostLine[] = []
    let total = 0
    let complete = recipe.parseComplete

    for (const ingredient of recipe.ingredients) {
      if (ingredient.kind === 'material') {
        const line = materialLine(ingredient.name, ingredient.quantity, ingredient.quantityText, stack)
        materials.push(line)
        if (line.lineCost == null) complete = false
        else total += line.lineCost
        continue
      }

      const options = ingredient.names.map((name) =>
        materialLine(name, 1, '1', stack),
      )
      const known = options.filter((option) => option.unitCost != null)
      const priced = options.filter(
        (option) => option.copperVendorUnit != null || option.unitCost != null,
      )
      const unpriced = options.filter(
        (option) => option.copperVendorUnit == null && option.unitCost == null,
      )
      const groupComplete = options.length > 0 && known.length === options.length
      const cheapestComplete = groupComplete
        ? [...known].sort((left, right) => (left.unitCost ?? 0) - (right.unitCost ?? 0))[0]
        : undefined
      const lineCost =
        cheapestComplete?.unitCost == null
          ? null
          : cheapestComplete.unitCost * ingredient.quantity
      if (lineCost == null) complete = false
      else total += lineCost
      const pricedNames = priced.map((option) => option.name).join(', ')
      const unpricedNames = unpriced.map((option) => option.name).join(', ')
      const cheapestPriced =
        !groupComplete && priced.length > 0
          ? [...priced].sort(
              (left, right) =>
                (left.unitCost ?? left.copperVendorUnit ?? 0) -
                (right.unitCost ?? right.copperVendorUnit ?? 0),
            )[0]
          : undefined
      groups.push({
        groupName: ingredient.groupName,
        quantity: ingredient.quantity,
        quantityText: ingredient.quantityText,
        options,
        lineCost,
        chosenName: cheapestComplete?.name ?? cheapestPriced?.name ?? null,
        complete: groupComplete,
        note: groupComplete
          ? `Any ${ingredient.quantityText} × ${ingredient.groupName}: lowest named-vendor unit cost is ${cheapestComplete?.name ?? ''}.`
          : priced.length > 0 && unpriced.length > 0
            ? `Priced alternatives: ${pricedNames}. Other allowed alternatives (${unpricedNames}) have no named vendor or complete craft cost, so this requirement is incomplete and is not included in the material total.`
            : `Any ${ingredient.quantityText} × ${ingredient.groupName} needs a named vendor price or complete craft cost for every type member.`,
      })
    }

    return {
      itemId: recipe.itemId,
      complete,
      cost: complete ? total : null,
      note: complete ? 'Calculated from copper vendor prices.' : 'Price unknown',
      materials,
      groups,
    }
  }

  const rows: CraftProfitRow[] = []
  for (const [itemId, recipes] of recipesByItem) {
    const item = itemsById.get(itemId)
    if (!item) continue
    const recipeDetails = recipes.map((recipe) => evaluateRecipe(recipe, [itemId]))
    const detail = craftCostForItem(itemId, [])
    const sellValue = item.cannotSell ? null : parseStoredPrice(item.sellPrice)
    const sellCopper = item.cannotSell ? null : sharedCopperSell([item])
    const vendorQuotes = item.vendorQuotes ?? []
    const vendorValues = vendorQuotes.map((quote) => quote.value)
    const vendorUnit = vendorValues.length > 0 ? Math.min(...vendorValues) : null
    const copperVendorQuotes = (item.scrapedQuotes ?? []).filter((quote) => quote.kind === 'vendor')
    const complete = detail.complete && detail.cost != null && sellCopper != null
    const profitCopper =
      complete && detail.cost != null && sellCopper != null ? sellCopper - detail.cost : null
    let status = 'Complete'
    if (item.cannotSell) status = 'Incomplete: stored as cannot sell'
    else if (sellCopper == null && !detail.complete) {
      status =
        sellValue == null
          ? 'Incomplete: Sell price and material price unknown'
          : 'Incomplete: Sell currency not stated, and material price unknown'
    } else if (sellCopper == null) {
      status =
        sellValue == null
          ? 'Incomplete: Sell price unknown'
          : 'Incomplete: Sell currency not stated'
    } else if (!detail.complete) status = 'Incomplete: material price unknown'
    rows.push({
      itemId,
      name: item.name,
      icon: item.icon ?? null,
      recipes,
      sellPriceText: item.sellPrice,
      sellValue,
      sellCopper,
      vendorUnit,
      vendorQuotes,
      copperVendorQuotes,
      listedQuotes: dedupeListedQuotes(
        (item.scrapedQuotes ?? []).filter((quote) => quote.kind === 'listed'),
      ),
      scrapedQuotes: item.scrapedQuotes ?? [],
      cannotSell: item.cannotSell,
      silverBase: item.silverBase,
      silverMax: item.silverMax,
      craftCost: detail.cost,
      craftCostCopper: detail.cost,
      profit: profitCopper,
      profitCopper,
      complete,
      status,
      detail,
      recipeDetails,
    })
  }

  return rows.sort((left, right) => left.name.localeCompare(right.name))
}

export function sortCraftProfitRows(
  rows: CraftProfitRow[],
  direction: 'asc' | 'desc',
): CraftProfitRow[] {
  const complete = rows.filter((row) => row.complete && row.profitCopper != null)
  const incomplete = rows.filter((row) => !row.complete || row.profitCopper == null)
  complete.sort((left, right) => {
    const delta = (left.profitCopper ?? 0) - (right.profitCopper ?? 0)
    return direction === 'asc' ? delta : -delta
  })
  incomplete.sort((left, right) => left.name.localeCompare(right.name))
  return [...complete, ...incomplete]
}

export function summarizeCraftProfits(rows: CraftProfitRow[]): {
  craftable: number
  complete: number
  incomplete: number
  missingMaterialPrice: number
  missingSellPrice: number
  cannotSell: number
} {
  const complete = rows.filter((row) => row.complete).length
  return {
    craftable: rows.length,
    complete,
    incomplete: rows.length - complete,
    missingMaterialPrice: rows.filter((row) => row.craftCostCopper == null).length,
    missingSellPrice: rows.filter((row) => !row.cannotSell && row.sellCopper == null).length,
    cannotSell: rows.filter((row) => row.cannotSell).length,
  }
}
