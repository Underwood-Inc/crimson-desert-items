import { describe, expect, test } from 'vitest'
import {
  bareStoredPriceToCopper,
  parseCraftingRecipeTokens,
  parseVendorPriceQuotes,
} from '../molecules/catalog/craftingCost.ts'

describe('crafting recipe parser', () => {
  test('reads Acria Sword materials and the Power Core alternative group', () => {
    const recipe = parseCraftingRecipeTokens('acria-sword', 'Crafting Recipes', [
      'Crafted at',
      'Smith',
      'Materials',
      '20',
      'Abyss Cell',
      'Any',
      '3',
      'Kuku Pot Sealed Item',
      'Power Core - Gate of Collapse, Power Core - Ore of Resipiscence, Power Core - Casket of Illusions, Power Core - Crown of Shadows, Power Core - Spire of Defiance',
    ])
    expect(recipe.parseComplete).toBe(true)
    expect(recipe.station).toBe('Smith')
    expect(recipe.ingredients).toEqual([
      { kind: 'material', quantity: 20, quantityText: '20', name: 'Abyss Cell' },
      {
        kind: 'alternatives',
        quantity: 3,
        quantityText: '3',
        groupName: 'Kuku Pot Sealed Item',
        names: [
          'Power Core - Gate of Collapse',
          'Power Core - Ore of Resipiscence',
          'Power Core - Casket of Illusions',
          'Power Core - Crown of Shadows',
          'Power Core - Spire of Defiance',
        ],
      },
    ])
  })
})

describe('vendor price tokens', () => {
  test('reads bare Sold By prices and ignores counts and trust levels', () => {
    expect(
      parseVendorPriceQuotes([
        'Street Vendor',
        'Southern Street Vendor',
        '18',
        'Show all 36 vendors',
      ]),
    ).toEqual([
      {
        value: 18,
        text: '18',
        label: 'Street Vendor · Southern Street Vendor',
      },
    ])
    expect(
      parseVendorPriceQuotes([
        'Olive',
        "Tariv Sorcerer Provisioner's Shop",
        'Trust 2 with Olive',
        '5.40',
      ]).map((quote) => quote.value),
    ).toEqual([5.4])
  })

  test('converts bare stored vendor text to copper using silver decimals', () => {
    expect(bareStoredPriceToCopper('18')).toBe(18)
    expect(bareStoredPriceToCopper('1.20')).toBe(120)
    expect(bareStoredPriceToCopper('not a price')).toBeNull()
  })
})
