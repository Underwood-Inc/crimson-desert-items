import { describe, expect, test } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import {
  buildCraftProfitRows,
  summarizeCraftProfits,
} from '../molecules/catalog/craftingCost.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

describe('stored crafting catalog', () => {
  const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

  test('counts complete and incomplete craftable items from stored prices', () => {
    const rows = buildCraftProfitRows(catalog.listCraftingCatalog())
    const summary = summarizeCraftProfits(rows)
    expect(summary.craftable).toBe(1648)
    expect(summary.complete + summary.incomplete).toBe(1648)
    expect(summary.complete).toBe(428)
    expect(summary.missingSellPrice).toBe(1067)
    expect(summary.missingMaterialPrice).toBe(566)
    const ancient = rows.find((row) => row.itemId === 'ancient-shield')
    expect(ancient?.complete).toBe(true)
    expect(ancient?.craftCostCopper).toBeGreaterThan(0)
    expect(summary.incomplete).toBeGreaterThan(0)
    const iron = rows
      .flatMap((row) => row.recipeDetails.flatMap((detail) => detail.materials))
      .find((line) => line.name === 'Iron Ore')
    expect(iron?.vendorUnit).toBe(18)
    expect(iron?.copperVendorUnit).toBe(16)
    expect(iron?.basis === 'vendor' || iron?.basis === 'craft' || iron?.lineCost == null).toBe(true)
    const honey = rows
      .flatMap((row) => [
        ...(row.detail?.materials ?? []),
        ...(row.detail?.groups.flatMap((group) => group.options) ?? []),
      ])
      .find((line) => line.name === 'Honey')
    expect(honey?.vendorUnit).toBe(8)
    expect(new Set(honey?.vendorQuotes.map((quote) => quote.value))).toEqual(new Set([8, 20]))
    expect(honey?.copperVendorUnit).toBe(8)
    const nested = rows.find((row) =>
      row.detail?.materials.some((line) => line.craftable) ||
      row.detail?.groups.some((group) => group.options.some((option) => option.craftable)),
    )
    expect(nested).toBeTruthy()
  })
})
