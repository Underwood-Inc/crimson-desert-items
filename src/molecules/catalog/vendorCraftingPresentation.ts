import { expandCraftStation } from './vendorCraftStation.ts'

export interface CraftingAlternativeGroup {
  quantityText: string
  groupName: string
  optionNames: string[]
}

export interface CraftingRecipeView {
  introLines: string[]
  station: string | null
  materials: string[]
  alternativeGroups: CraftingAlternativeGroup[]
}

export function presentCraftingRecipeView(tokens: string[]): CraftingRecipeView {
  const introLines: string[] = []
  const materials: string[] = []
  const alternativeGroups: CraftingAlternativeGroup[] = []
  let station: string | null = null
  let index = 0
  while (index < tokens.length && tokens[index] !== 'Crafted at' && tokens[index] !== 'Materials') {
    if (tokens[index]) introLines.push(tokens[index] ?? '')
    index += 1
  }
  if (tokens[index] === 'Crafted at' && tokens[index + 1]) {
    station = expandCraftStation(tokens[index + 1] ?? null)
    index += 2
  }
  if (tokens[index] === 'Materials') index += 1
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    if (token === 'Any') {
      const qty = tokens[index + 1] ?? ''
      const group = tokens[index + 2] ?? ''
      const options = tokens[index + 3] ?? ''
      alternativeGroups.push({
        quantityText: qty,
        groupName: group,
        optionNames: options
          ? options
              .split(',')
              .map((name) => name.trim())
              .filter(Boolean)
          : [],
      })
      index += 4
      continue
    }
    const qty = token
    const name = tokens[index + 1] ?? ''
    if (/^\d+$/.test(qty) && name) {
      materials.push(`${qty} × ${name}`)
      index += 2
      continue
    }
    if (
      (token === 'Required to Learn' || token === 'Required Blueprint' || token === 'Crafting Station') &&
      name &&
      !/^\d+$/.test(name)
    ) {
      introLines.push(`${token}: ${name}`)
      index += 2
      continue
    }
    if (token) introLines.push(token)
    index += 1
  }
  return { introLines, station, materials, alternativeGroups }
}

/** Table-style blocks (name / xQty / — columns). */
export function presentCraftingTableView(tokens: string[]): CraftingRecipeView {
  const introLines: string[] = []
  const materials: string[] = []
  const alternativeGroups: CraftingAlternativeGroup[] = []
  let station: string | null = null
  let index = 0
  while (index < tokens.length && tokens[index] !== 'Materials') {
    const token = tokens[index] ?? ''
    if (token && token !== 'Qty' && token !== 'Alternatives') introLines.push(token)
    index += 1
  }
  if (tokens[index] === 'Materials') index += 1
  while (tokens[index] === 'Qty' || tokens[index] === 'Alternatives') index += 1
  while (index < tokens.length) {
    const name = tokens[index] ?? ''
    const qty = tokens[index + 1] ?? ''
    const dash = tokens[index + 2] ?? ''
    if (name && /^x\d+$/i.test(qty) && dash === '—') {
      materials.push(`${qty.slice(1)} × ${name}`)
      index += 3
      continue
    }
    if (/^x\d+$/i.test(name) && tokens[index - 1]) {
      materials.push(`${name.slice(1)} × ${tokens[index - 1]}`)
      index += 1
      continue
    }
    if (name === 'Cooking Griddle' || name === 'Grindstone' || /Griddle|Smith|Plate/i.test(name)) {
      station = name
      index += 1
      continue
    }
    if (name && name !== '—') introLines.push(name)
    index += 1
  }
  return { introLines, station, materials, alternativeGroups }
}

/** Secondary catalog blocks titled "Crafting" (materials with x10 quantities, station list). */
export function presentCraftingGuideView(tokens: string[]): CraftingRecipeView {
  const introLines: string[] = []
  const materials: string[] = []
  const alternativeGroups: CraftingAlternativeGroup[] = []
  let station: string | null = null
  let index = 0
  while (index < tokens.length && tokens[index] !== 'Materials') {
    const left = tokens[index] ?? ''
    const right = tokens[index + 1] ?? ''
    if (left === 'Required Blueprint' && right) {
      introLines.push(`${left}: ${right}`)
      index += 2
      continue
    }
    if (left) introLines.push(left)
    index += 1
  }
  if (tokens[index] === 'Materials') index += 1
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    if (token === 'Crafting Station') {
      station = next || station
      index += 2
      continue
    }
    if (/^x\d+$/i.test(next) && token) {
      materials.push(`${next.slice(1)} × ${token}`)
      index += 2
      continue
    }
    if (/^\d+\s+locations?$/i.test(token)) {
      introLines.push(token)
      index += 1
      continue
    }
    if (token) introLines.push(token)
    index += 1
  }
  return { introLines, station, materials, alternativeGroups }
}