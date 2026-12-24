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
      summaryText={[
        `${board.summary.craftable} craftable recipes.`,
        `${board.summary.complete} have material cost and sell price.`,
        `${board.summary.incomplete} are incomplete.`,
        `${board.summary.missingMaterialPrice} lack material pricing.`,
        `${board.summary.missingSellPrice} lack a stated sell price.`,
        `${board.summary.cannotSell} cannot be sold.`,
      ].join(' ')}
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
