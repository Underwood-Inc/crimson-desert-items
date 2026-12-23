import { useMemo, useState } from 'react'
import { CraftingHelper } from '../components/CraftingHelper.tsx'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { buildCraftingBoard } from '../../recipes/buildCraftingBoard.ts'
import type { ItemCatalog } from '../../sockets/ItemCatalog.ts'

interface CatalogCraftingProps {
  catalog: ItemCatalog
  search: string
  assetBaseUrl: string
}

export function CatalogCrafting({ catalog, search, assetBaseUrl }: CatalogCraftingProps) {
  const [filter, setFilter] = useState<'all' | 'complete' | 'incomplete'>('all')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const board = useMemo(
    () => buildCraftingBoard(catalog, { search, filter, sortDirection }, selectedId),
    [catalog, search, filter, sortDirection, selectedId],
  )

  return (
    <CraftingHelper
      summaryText={`${board.summary.craftable} craftable items. ${board.summary.complete} have a complete copper cost and sell price. ${board.summary.incomplete} are incomplete. ${board.summary.missingMaterialPrice} lack a complete material cost. ${board.summary.missingSellPrice} have no sell price with a stated currency. ${board.summary.cannotSell} are stored as cannot sell.`}
      filter={filter}
      sortDirection={sortDirection}
      rows={board.rows}
      selectedId={board.selected?.itemId ?? null}
      onFilter={setFilter}
      onSortProfit={() => setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'))}
      onSelect={setSelectedId}
      itemImageUrl={(icon) => iconUrl(icon, assetBaseUrl)}
      materialImageUrl={(name) => iconUrl(catalog.iconForName(name), assetBaseUrl)}
      assetBaseUrl={assetBaseUrl}
    />
  )
}
