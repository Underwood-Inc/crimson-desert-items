import type { CraftingRecipeView } from './vendorCraftingPresentation.ts'

export interface RecipeIngredientRow {
  name: string
  quantity: string
  alternatives?: string[]
}

export function recipeIngredientRowsFromView(view: CraftingRecipeView): RecipeIngredientRow[] {
  const rows: RecipeIngredientRow[] = []
  for (const line of view.materials) {
    const parts = line.match(/^(\d+)\s*×\s*(.+)$/)
    if (parts) {
      rows.push({ quantity: parts[1]!, name: parts[2]!.trim() })
      continue
    }
    rows.push({ quantity: '1', name: line.trim() })
  }
  for (const group of view.alternativeGroups) {
    rows.push({
      name: group.groupName,
      quantity: group.quantityText,
      alternatives: group.optionNames.length > 0 ? [...group.optionNames] : undefined,
    })
  }
  return rows
}