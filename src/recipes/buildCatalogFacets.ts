import type { CatalogFacetSnapshot } from '../atoms/catalogFacets.ts'
import type { ItemQuery } from '../atoms/catalogQuery.ts'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import {
  buildNarrowedFilterSelects,
  buildNarrowedMetricOptions,
  buildNarrowedSortOptions,
  narrowFacetLists,
  type FacetSelectOption,
} from '../molecules/catalog/catalogFacetOptions.ts'
import {
  catalogQueriesEqual,
  reconcileCatalogQuery,
  resolveBestInSlotUi,
  type BestInSlotUiState,
} from '../molecules/catalog/catalogFilterState.ts'
import type { ListItem } from '../atoms/catalogList.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export interface CatalogFacetContext {
  snapshot: CatalogFacetSnapshot
  filterOptions: ReturnType<typeof buildNarrowedFilterSelects>
  metricOptions: FacetSelectOption[]
  sortOptions: FacetSelectOption[]
  bestInSlotUi: BestInSlotUiState
  adjustmentNotes: string[]
}

export function buildCatalogFacetContext(input: {
  catalog: ItemCatalog
  query: ItemQuery
  searchText: string
  categories: string[]
  subcategories: string[]
  allSubcategories: string[]
  metrics: MetricDefinition[]
  characters: string[]
  usableOnEquipment: string[]
  categoryImages: Record<string, string | null>
  categoryImageUrl: (icon: string | null) => string | null
  filteredItemsOverride?: ListItem[]
}): { context: CatalogFacetContext; query: ItemQuery } {
  const snapshot = input.catalog.queryFacetSnapshot(input.query, input.searchText)
  const filteredItems =
    input.filteredItemsOverride ??
    input.catalog.queryList(input.query, { searchText: input.searchText })
  const reconciled = reconcileCatalogQuery(input.query, snapshot, filteredItems, input.metrics)
  const query = reconciled.query
  const liveSnapshot = catalogQueriesEqual(query, input.query)
    ? snapshot
    : input.catalog.queryFacetSnapshot(query, input.searchText)
  const lists = narrowFacetLists(
    {
      categories: input.categories,
      subcategories:
        query.category === 'all' ? input.allSubcategories : input.subcategories,
      metrics: input.metrics,
      characters: input.characters,
      usableOnEquipment: input.usableOnEquipment,
    },
    liveSnapshot,
  )
  const filterOptions = buildNarrowedFilterSelects({
    lists,
    snapshot: liveSnapshot,
    categoryImages: input.categoryImages,
    categoryImageUrl: input.categoryImageUrl,
  })
  const bestInSlotUi = resolveBestInSlotUi(filteredItems, input.metrics, query)
  return {
    query,
    context: {
      snapshot: liveSnapshot,
      filterOptions,
      metricOptions: buildNarrowedMetricOptions(lists.metrics),
      sortOptions: buildNarrowedSortOptions(lists.metrics),
      bestInSlotUi,
      adjustmentNotes: reconciled.notes,
    },
  }
}