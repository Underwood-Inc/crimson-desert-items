import {
  buildCraftProfitRows,
  sortCraftProfitRows,
  summarizeCraftProfits,
  type CraftProfitRow,
} from '../molecules/catalog/craftingCost.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export interface CraftingBoardInput {
  search: string
  filter: 'all' | 'complete' | 'incomplete'
  sortDirection: 'asc' | 'desc'
}

export interface CraftingBoard {
  rows: CraftProfitRow[]
  summary: ReturnType<typeof summarizeCraftProfits>
  selected: CraftProfitRow | null
}

export function buildCraftingBoard(
  catalog: ItemCatalog,
  input: CraftingBoardInput,
  selectedId: string | null,
): CraftingBoard {
  const allRows = buildCraftProfitRows(catalog.listCraftingCatalog())
  const summary = summarizeCraftProfits(allRows)
  const needle = input.search.trim().toLowerCase()
  const searched = needle
    ? allRows.filter((row) => row.name.toLowerCase().includes(needle) || row.itemId.includes(needle))
    : allRows
  const filtered = searched.filter((row) => {
    if (input.filter === 'complete') return row.complete
    if (input.filter === 'incomplete') return !row.complete
    return true
  })
  const rows = sortCraftProfitRows(filtered, input.sortDirection)
  return {
    rows,
    summary,
    selected: rows.find((row) => row.itemId === selectedId) ?? rows[0] ?? null,
  }
}
