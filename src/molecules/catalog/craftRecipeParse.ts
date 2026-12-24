import type { CraftingAlternativeSource, CraftingCatalogInput } from '../../atoms/craftingCatalog.ts'
import type { ParsedIngredient, ParsedRecipe } from './craftingCostTypes.ts'

const RECIPE_STOP = new Set(['Required to Learn', 'Required Blueprint', 'Crafting Station'])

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

