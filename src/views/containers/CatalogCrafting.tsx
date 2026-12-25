import { useMemo, useState } from 'react'
import { CraftingHelper } from '../components/CraftingHelper.tsx'
import { CraftingSearch } from '../components/CraftingSearch.tsx'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { buildCraftingBoard } from '../../recipes/buildCraftingBoard.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { ItemCatalog } from '../../sockets/ItemCatalog.ts'
import type { RecentSearchStore } from '../../sockets/RecentSearchStore.ts'

interface CatalogCraftingProps {
  catalog: ItemCatalog
  committedSearch: string
  assetBaseUrl: string
  categories: string[]
  allSubcategories: string[]
  metrics: MetricDefinition[]
  rarities: string[]
  tiers: string[]
  characters: string[]
  recentSearchStore: RecentSearchStore
  onSearchDebounced: (search: string) => void
  onSearchImmediate: (search: string) => void
  searchSyncToken: number
}

export function CatalogCrafting({
  catalog,
  committedSearch,
  assetBaseUrl,
  categories,
  allSubcategories,
  metrics,
  rarities,
  tiers,
  characters,
  recentSearchStore,
  onSearchDebounced,
  onSearchImmediate,
  searchSyncToken,
}: CatalogCraftingProps) {
  const [filter, setFilter] = useState<'all' | 'complete' | 'incomplete'>('all')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const board = useMemo(
    () =>
      buildCraftingBoard(catalog, { search: committedSearch, filter, sortDirection }, selectedId),
    [catalog, committedSearch, filter, sortDirection, selectedId],
  )

  const { summary } = board
  const summaryShort = [
    `${summary.craftable} craftable`,
    `${summary.complete} with profit`,
    `${summary.incomplete} incomplete`,
  ].join(' · ')

  return (
    <>
      <CraftingSearch
        committedSearch={committedSearch}
        matchCount={board.rows.length}
        categories={categories}
        subcategories={allSubcategories}
        metrics={metrics}
        rarities={rarities}
        tiers={tiers}
        characters={characters}
        recentSearchStore={recentSearchStore}
        onSearchDebounced={onSearchDebounced}
        onSearchImmediate={onSearchImmediate}
        searchSyncToken={searchSyncToken}
      />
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
    </>
  )
}
