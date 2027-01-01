import { describe, expect, test } from 'vitest'
import {
  presentCraftingGuideView,
  presentCraftingRecipeView,
  presentCraftingTableView,
} from '../molecules/catalog/vendorCraftingPresentation.ts'

describe('vendorCraftingPresentation', () => {
  test('presentCraftingRecipeView parses intro, station, and any-groups', () => {
    const view = presentCraftingRecipeView([
      'Requires heat.',
      'Crafted at',
      'Campfire',
      'Materials',
      '2',
      'Fish',
      'Any',
      '1',
      'Meat',
      'Tough Meat, Lean Meat',
    ])
    expect(view.station).toContain('Campfire')
    expect(view.materials).toContain('2 × Fish')
    expect(view.alternativeGroups[0]?.optionNames).toContain('Tough Meat')
  })

  test('presentCraftingTableView reads qty/alternatives columns', () => {
    const view = presentCraftingTableView([
      'Recipe',
      'Materials',
      'Qty',
      'Alternatives',
      'Iron Ore',
      'x4',
      '—',
      'Cooking Griddle',
    ])
    expect(view.materials[0]).toContain('Iron Ore')
    expect(view.station).toBe('Cooking Griddle')
  })

  test('presentCraftingGuideView handles blueprint and x-quantity rows', () => {
    const view = presentCraftingGuideView([
      'Required Blueprint',
      'Plan A',
      'Materials',
      'Herb',
      'x3',
      'Crafting Station',
      'Campfire',
      '3 locations',
    ])
    expect(view.introLines.join(' ')).toContain('Plan A')
    expect(view.materials[0]).toContain('Herb')
    expect(view.station).toBe('Campfire')
  })
})