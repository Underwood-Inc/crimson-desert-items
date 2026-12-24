import { dedupeListedQuotes } from './dedupeListedQuotes.ts'
import { collectRecipes } from './craftRecipeParse.ts'
import {
  chooseUnitCost,
  indexItems,
  narrowCraftMaterialMatches,
  sharedBuy,
  sharedCopperSell,
  sharedCopperVendor,
  sharedListedCopper,
  sharedSell,
  sharedSilver,
  sharedVendor,
  sharedBuyCopper,
} from './craftMaterialPricing.ts'
import { parseStoredPrice } from './storedPriceTokens.ts'

import type { CraftingCatalogInput } from '../../atoms/craftingCatalog.ts'
import type {
  AlternativeCostLine,
  CraftCostResult,
  CraftProfitRow,
  MaterialCostLine,
  ParsedRecipe,
} from './craftingCostTypes.ts'

export type {
  AlternativeCostLine,
  CostBasis,
  CraftCostResult,
  CraftProfitRow,
  MaterialCostLine,
  ParsedAlternativeGroup,
  ParsedIngredient,
  ParsedMaterial,
  ParsedRecipe,
} from './craftingCostTypes.ts'

export {
  bareStoredPriceToCopper,
  bareVendorPriceProps,
  isBarePrice,
  parseStoredPrice,
  parseVendorPriceQuotes,
  soldByCatalogTokenToCopper,
  vendorQuoteToCopper,
} from './storedPriceTokens.ts'

export { parseCraftingRecipeTokens, collectRecipes } from './craftRecipeParse.ts'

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
