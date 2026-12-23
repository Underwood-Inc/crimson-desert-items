import { describe, expect, test } from 'vitest'
import {
  buildCraftProfitRows,
  sortCraftProfitRows,
} from '../molecules/catalog/craftingCost.ts'
import type { CraftingCatalogInput } from '../atoms/craftingCatalog.ts'

describe('craft profit', () => {
  const input: CraftingCatalogInput = {
    items: [
      {
        id: 'ore',
        name: 'Iron Ore',
        buyPrice: '2',
        sellPrice: '1',
        cannotSell: false,
        silverBase: 10,
        silverMax: 10,
        scrapedQuotes: [
          { value: 2, text: '2', label: 'Test Vendor', currency: 'copper', kind: 'vendor' },
        ],
      },
      {
        id: 'blade',
        name: 'Test Blade',
        buyPrice: null,
        sellPrice: '20',
        cannotSell: false,
        silverBase: 40,
        silverMax: 80,
        scrapedQuotes: [
          { value: 20, text: '20', label: 'sell', currency: 'copper', kind: 'sell' },
        ],
      },
      {
        id: 'unknown-mat',
        name: 'Mystery Ore',
        buyPrice: null,
        sellPrice: null,
        cannotSell: false,
        silverBase: null,
        silverMax: null,
      },
      {
        id: 'mystery-blade',
        name: 'Mystery Blade',
        buyPrice: null,
        sellPrice: '50',
        cannotSell: false,
        silverBase: null,
        silverMax: null,
      },
    ],
    recipes: [
      {
        itemId: 'blade',
        title: 'Crafting Recipes',
        tokens: ['Crafted at', 'Smith', 'Materials', '3', 'Iron Ore'],
      },
      {
        itemId: 'mystery-blade',
        title: 'Crafting Recipes',
        tokens: ['Crafted at', 'Smith', 'Materials', '1', 'Mystery Ore'],
      },
    ],
    alternatives: [],
  }

  test('does not treat a missing price as zero', () => {
    const rows = buildCraftProfitRows(input)
    const mystery = rows.find((row) => row.itemId === 'mystery-blade')
    expect(mystery?.complete).toBe(false)
    expect(mystery?.craftCost).toBeNull()
    expect(mystery?.profit).toBeNull()
    expect(mystery?.status).toContain('unknown')
  })

  test('does not use Silver Price or Sell price as a material cost', () => {
    const silverOnly: CraftingCatalogInput = {
      items: [
        {
          id: 'stalk',
          name: 'Bamboo Stalk',
          buyPrice: null,
          sellPrice: '9',
          cannotSell: false,
          silverBase: 2,
          silverMax: 22,
        },
        {
          id: 'basket',
          name: 'Basket',
          buyPrice: null,
          sellPrice: '20',
          cannotSell: false,
          silverBase: 40,
          silverMax: 40,
        },
      ],
      recipes: [
        {
          itemId: 'basket',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'Craft', 'Materials', '1', 'Bamboo Stalk'],
        },
      ],
      alternatives: [],
    }
    const basket = buildCraftProfitRows(silverOnly).find((row) => row.itemId === 'basket')
    expect(basket?.detail?.materials[0]?.buyUnit).toBeNull()
    expect(basket?.detail?.materials[0]?.sellUnit).toBe(9)
    expect(basket?.detail?.materials[0]?.silverBase).toBe(2)
    expect(basket?.craftCost).toBeNull()
    expect(basket?.complete).toBe(false)
  })

  test('uses stored Sold By vendor quotes when scraped copper vendor rows are absent', () => {
    const withStoredVendor: CraftingCatalogInput = {
      items: [
        {
          id: 'fiber',
          name: 'Plant Fiber',
          buyPrice: null,
          sellPrice: '0.12',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
          vendorQuotes: [{ value: 6, text: '6', label: 'Vendor' }],
        },
        {
          id: 'rope',
          name: 'Rope',
          buyPrice: null,
          sellPrice: '0.30',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
        },
      ],
      recipes: [
        {
          itemId: 'rope',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'Craft', 'Materials', '2', 'Plant Fiber'],
        },
      ],
      alternatives: [],
    }
    const row = buildCraftProfitRows(withStoredVendor).find((entry) => entry.itemId === 'rope')
    expect(row?.craftCostCopper).toBe(12)
    expect(row?.sellCopper).toBe(30)
    expect(row?.complete).toBe(true)
  })

  test('computes profit from copper vendor cost and a sell price with stated currency', () => {
    const blade = buildCraftProfitRows(input).find((row) => row.itemId === 'blade')
    expect(blade?.craftCostCopper).toBe(6)
    expect(blade?.sellValue).toBe(20)
    expect(blade?.sellCopper).toBe(20)
    expect(blade?.profitCopper).toBe(14)
    expect(blade?.complete).toBe(true)
  })

  test('does not convert or use a sell price whose currency is not stated', () => {
    const unstated: CraftingCatalogInput = {
      items: [
        {
          id: 'ore',
          name: 'Iron Ore',
          buyPrice: null,
          sellPrice: null,
          cannotSell: false,
          silverBase: null,
          silverMax: null,
          scrapedQuotes: [
            { value: 2, text: '2', label: 'Test Vendor', currency: 'copper', kind: 'vendor' },
          ],
        },
        {
          id: 'blade',
          name: 'Test Blade',
          buyPrice: null,
          sellPrice: '20 silver coins',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
        },
      ],
      recipes: [
        {
          itemId: 'blade',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'Smith', 'Materials', '3', 'Iron Ore'],
        },
      ],
      alternatives: [],
    }
    const blade = buildCraftProfitRows(unstated).find((row) => row.itemId === 'blade')
    expect(blade?.craftCostCopper).toBe(6)
    expect(blade?.sellValue).toBeNull()
    expect(blade?.sellCopper).toBeNull()
    expect(blade?.profitCopper).toBeNull()
    expect(blade?.complete).toBe(false)
    expect(blade?.status).toContain('Sell price unknown')
  })

  test('sorts complete profits ahead of incomplete rows', () => {
    const sorted = sortCraftProfitRows(buildCraftProfitRows(input), 'desc')
    expect(sorted[0]?.itemId).toBe('blade')
    expect(sorted.at(-1)?.complete).toBe(false)
  })

  test('follows a nested craft and stops a recipe loop', () => {
    const nested: CraftingCatalogInput = {
      items: [
        {
          id: 'cell',
          name: 'Abyss Cell',
          buyPrice: '5',
          sellPrice: null,
          cannotSell: false,
          silverBase: null,
          silverMax: null,
          scrapedQuotes: [
            { value: 5, text: '5', label: 'Test Vendor', currency: 'copper', kind: 'vendor' },
          ],
        },
        {
          id: 'gear',
          name: 'Aegis I',
          buyPrice: null,
          sellPrice: '30',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
          scrapedQuotes: [
            { value: 30, text: '30', label: 'sell', currency: 'copper', kind: 'sell' },
          ],
        },
        {
          id: 'armor',
          name: 'Aegis Armor',
          buyPrice: null,
          sellPrice: '40',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
          scrapedQuotes: [
            { value: 40, text: '40', label: 'sell', currency: 'copper', kind: 'sell' },
          ],
        },
        {
          id: 'loop-a',
          name: 'Loop A',
          buyPrice: null,
          sellPrice: '9',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
        },
        {
          id: 'loop-b',
          name: 'Loop B',
          buyPrice: null,
          sellPrice: '9',
          cannotSell: false,
          silverBase: null,
          silverMax: null,
        },
      ],
      recipes: [
        {
          itemId: 'gear',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'WitchCraft', 'Materials', '2', 'Abyss Cell'],
        },
        {
          itemId: 'armor',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'WitchCraft', 'Materials', '1', 'Aegis I'],
        },
        {
          itemId: 'loop-a',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'Smith', 'Materials', '1', 'Loop B'],
        },
        {
          itemId: 'loop-b',
          title: 'Crafting Recipes',
          tokens: ['Crafted at', 'Smith', 'Materials', '1', 'Loop A'],
        },
      ],
      alternatives: [],
    }
    const rows = buildCraftProfitRows(nested)
    const armor = rows.find((row) => row.itemId === 'armor')
    expect(armor?.detail?.materials[0]?.craftable).toBe(true)
    expect(armor?.detail?.materials[0]?.craftUnit).toBe(10)
    expect(armor?.craftCostCopper).toBe(10)
    expect(armor?.profitCopper).toBe(30)
    const loop = rows.find((row) => row.itemId === 'loop-a')
    expect(loop?.complete).toBe(false)
    expect(loop?.craftCost).toBeNull()
  })
})
