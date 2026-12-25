import type {
  CatalogMeta,
  DrillPath,
  GroupLevel,
  GroupSummary,
  ListItem,
  ListRow,
} from '../atoms/catalogList.ts'
import type { ItemQuery } from '../atoms/catalogQuery.ts'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import {
  buildListRows,
  buildResultSummary,
  buildResultSummaryHeadline,
  scopeItems,
  summarizeGroups,
} from '../molecules/catalog/queryItems.ts'
import { resolveCatalogListLevel } from '../molecules/catalog/catalogFilterState.ts'
import { buildAtFacets, facetMatchesExactly, type AtFacet } from '../molecules/search/atSuggestions.ts'
import { dropIncompleteAtToken } from '../molecules/search/parseSearchQuery.ts'
import {
  resolveEffectiveCatalogQuery,
  type CategoryMetricCounts,
} from '../molecules/catalog/categoryMetricQuery.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export interface CatalogListingInput {
  catalog: ItemCatalog
  query: ItemQuery
  drill: DrillPath
  metrics: MetricDefinition[]
  meta: CatalogMeta
  categories: string[]
  allSubcategories: string[]
  rarities: string[]
  tiers: string[]
  characters: string[]
  categoryMetricCounts: CategoryMetricCounts
  adjustmentNotes?: string[]
}

export interface CatalogListing {
  subcategories: string[]
  atFacets: AtFacet[]
  filteredItems: ListItem[]
  listedItems: ListItem[]
  level: GroupLevel | 'items'
  groups: GroupSummary[]
  rows: ListRow[]
  selectedMetric: MetricDefinition | undefined
  summaryHeadline: string
  summaryLines: string[]
  visibleCount: number
}

export function listCatalog(input: CatalogListingInput): CatalogListing {
  const metricsByKey = new Map(input.metrics.map((metric) => [metric.key, metric]))
  const atFacets = buildAtFacets({
    categories: input.categories,
    subcategories: input.allSubcategories,
    metrics: input.metrics,
    rarities: input.rarities,
    tiers: input.tiers,
    characters: input.characters,
  })
  const catalogQuery = {
    ...input.query,
    search: dropIncompleteAtToken(input.query.search, (token) =>
      facetMatchesExactly(atFacets, token),
    ),
  }
  const { query: effectiveQuery, bestInSlotSuspended } = resolveEffectiveCatalogQuery(
    catalogQuery,
    input.metrics,
    input.categoryMetricCounts,
  )
  const searchOpts = { searchText: catalogQuery.search }
  const filteredItems = input.catalog.queryList(
    { ...effectiveQuery, bestInSlot: false },
    searchOpts,
  )
  const level = resolveCatalogListLevel(catalogQuery, input.drill)
  const scopedItems = scopeItems(filteredItems, input.drill, catalogQuery)
  const listedItems = effectiveQuery.bestInSlot
    ? input.catalog.queryList(effectiveQuery, searchOpts)
    : scopedItems
  const groups = level === 'items' ? [] : summarizeGroups(listedItems, level)
  const rows = level === 'items' ? buildListRows(listedItems, effectiveQuery) : []
  const selectedMetric = input.query.metricKey ? metricsByKey.get(input.query.metricKey) : undefined
  const withMetric = input.query.metricKey
    ? filteredItems.filter((item) => item.metrics[input.query.metricKey] != null).length
    : 0
  const slotGroupCount = new Set(listedItems.map((item) => item.slotLabel)).size
  const visibleCount =
    effectiveQuery.bestInSlot || level === 'items' ? listedItems.length : filteredItems.length
  return {
    subcategories: input.catalog.listSubcategories(input.query.category),
    atFacets,
    filteredItems,
    listedItems,
    level,
    groups,
    rows,
    selectedMetric,
    summaryHeadline: buildResultSummaryHeadline({
      catalogCount: input.meta.itemCount,
      matchedFilters: filteredItems.length,
      listed: visibleCount,
      withMetric,
      metricLabel: selectedMetric?.label ?? null,
      valueSourceLabel: input.query.valueSource === 'max' ? 'max refined' : 'base',
      bestInSlot: input.query.bestInSlot,
      bestInSlotSuspended,
      groupBySlot: input.query.groupBySlot,
      slotGroupCount,
    }),
    summaryLines: [
      ...(input.adjustmentNotes ?? []),
      ...buildResultSummary({
        catalogCount: input.meta.itemCount,
        matchedFilters: filteredItems.length,
        listed: visibleCount,
        withMetric,
        metricLabel: selectedMetric?.label ?? null,
        valueSourceLabel: input.query.valueSource === 'max' ? 'max refined' : 'base',
        bestInSlot: input.query.bestInSlot,
        bestInSlotSuspended,
        groupBySlot: input.query.groupBySlot,
        slotGroupCount,
      }),
    ],
    visibleCount,
  }
}