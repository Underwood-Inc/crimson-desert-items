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

  const { summary } = board
  const summaryShort = [
    `${summary.craftable} craftable`,
    `${summary.complete} with profit`,
    `${summary.incomplete} incomplete`,
  ].join(' · ')

  return (
    <CraftingHelper
      summaryShort={summaryShort}
      summaryText={[
        `${summary.craftable} craftable recipes.`,
        `${summary.complete} have material cost and sell price.`,
        `${summary.incomplete} are incomplete.`,
        `${summary.missingMaterialPrice} lack material pricing.`,
        `${summary.missingSellPrice} lack a stated sell price.`,
        `${summary.cannotSell} cannot be sold.`,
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
      materialItemId={(name) => catalog.itemIdForMaterialName(name)}
      assetBaseUrl={assetBaseUrl}
    />
  )
}
