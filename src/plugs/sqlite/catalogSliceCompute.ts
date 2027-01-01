import type { DrillPath } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import { catalogQueriesEqual } from '../../molecules/catalog/catalogFilterState.ts'
import { buildCatalogFacetContext } from '../../recipes/buildCatalogFacets.ts'
import type { CatalogBootstrap } from '../../recipes/loadCatalog.ts'
import { listCatalog } from '../../recipes/listCatalog.ts'

export interface CatalogSliceComputeInput {
  bootstrap: CatalogBootstrap
  facetQuery: ItemQuery
  drill: DrillPath
  deferredFacetQuery: ItemQuery
  deferredFacetSearchText: string
}

export function computeCatalogSliceFromBootstrap(input: CatalogSliceComputeInput) {
  const { bootstrap } = input
  const listing = listCatalog({
    catalog: bootstrap.catalog,
    query: input.facetQuery,
    drill: input.drill,
    metrics: bootstrap.metrics,
    meta: bootstrap.meta,
    categories: bootstrap.categories,
    allSubcategories: bootstrap.allSubcategories,
    rarities: bootstrap.rarities,
    tiers: bootstrap.tiers,
    characters: bootstrap.characters,
    categoryMetricCounts: bootstrap.categoryMetricCounts,
    adjustmentNotes: undefined,
  })
  const filteredItemsOverride = catalogQueriesEqual(input.deferredFacetQuery, input.facetQuery)
    ? listing.filteredItems
    : undefined
  const facetBundle = buildCatalogFacetContext({
    catalog: bootstrap.catalog,
    query: input.deferredFacetQuery,
    searchText: input.deferredFacetSearchText,
    categories: bootstrap.categories,
    subcategories: bootstrap.catalog.listSubcategories(input.deferredFacetQuery.category),
    allSubcategories: bootstrap.allSubcategories,
    metrics: bootstrap.metrics,
    characters: bootstrap.characters,
    usableOnEquipment: bootstrap.usableOnEquipment,
    categoryImages: bootstrap.categoryImages,
    categoryImageUrl: () => null,
    filteredItemsOverride,
  })
  return { listing, facetBundle }
}