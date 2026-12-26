import type { CatalogFacetSnapshot } from '../../atoms/catalogFacets.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import type { DrillPath, GroupLevel } from '../../atoms/catalogList.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { ListItem } from '../../atoms/catalogList.ts'
import { isNoSlotSubcategoryFilter } from './catalogNavigationState.ts'
import { CATALOG_COPY } from './catalogCopy.ts'
import { categoryLabel } from './categoryLabels.ts'
export function catalogQueriesEqual(left: ItemQuery, right: ItemQuery): boolean {
  return (Object.keys(left) as Array<keyof ItemQuery>).every((key) => left[key] === right[key])
}

export function hasNonNavigationCatalogFilters(query: ItemQuery): boolean {
  return (
    query.search.trim() !== '' ||
    query.rarity !== 'all' ||
    query.usableOn !== 'all' ||
    query.character !== 'all' ||
    query.dlc !== 'all' ||
    query.quest !== 'all' ||
    query.acquisitionStatus !== 'all' ||
    query.metricKey !== '' ||
    query.bestInSlot
  )
}

export function hasActiveCatalogFilters(query: ItemQuery): boolean {
  return (
    hasNonNavigationCatalogFilters(query) ||
    query.category !== 'all' ||
    query.subcategory !== 'all'
  )
}

export function resolveCatalogListLevel(
  query: ItemQuery,
  drill: DrillPath,
): GroupLevel | 'items' {
  if (query.bestInSlot || hasNonNavigationCatalogFilters(query)) {
    return 'items'
  }
  const navigated = drill.category != null
  if (query.category !== 'all' && !navigated) {
    return 'items'
  }
  if (!navigated) return 'category'
  if (drill.slot === null && query.subcategory === 'all') return 'slot'
  return 'items'
}

export function countItemsWithMetric(items: ListItem[], metricKey: string): number {
  if (!metricKey) return 0
  let count = 0
  for (const item of items) {
    if (item.metrics[metricKey] != null) count += 1
  }
  return count
}

export function pickBestInSlotMetric(
  items: ListItem[],
  metrics: MetricDefinition[],
  preferredKey?: string,
): string | null {
  if (preferredKey && countItemsWithMetric(items, preferredKey) > 0) {
    return preferredKey
  }
  let bestKey: string | null = null
  let bestCount = 0
  for (const metric of metrics) {
    const count = countItemsWithMetric(items, metric.key)
    if (count > bestCount) {
      bestCount = count
      bestKey = metric.key
    }
  }
  return bestCount > 0 ? bestKey : null
}

export function distinctSlotLabels(items: ListItem[]): number {
  return new Set(items.map((item) => item.slotLabel)).size
}

export interface BestInSlotUiState {
  disabled: boolean
  disabledReason: string | null
  groupBySlotDisabled: boolean
  groupBySlotReason: string | null
}

export function resolveBestInSlotUi(
  items: ListItem[],
  metrics: MetricDefinition[],
  query: ItemQuery,
): BestInSlotUiState {
  const metric = pickBestInSlotMetric(items, metrics, CATALOG_COPY.defaultBestInSlotMetric)
  if (!metric) {
    return {
      disabled: true,
      disabledReason:
        'No sortable metrics exist for the current filters. Best in slot needs items with stored metric values.',
      groupBySlotDisabled: true,
      groupBySlotReason: 'Group by slot requires Best in slot and multiple equipment slots in the results.',
    }
  }
  const slots = distinctSlotLabels(items)
  return {
    disabled: false,
    disabledReason: null,
    groupBySlotDisabled: !query.bestInSlot || slots <= 1,
    groupBySlotReason:
      slots <= 1
        ? 'Only one slot group appears in the current results, so grouping would not change the table.'
        : null,
  }
}

export interface ReconcileResult {
  query: ItemQuery
  notes: string[]
}

function facetHasValue(
  snapshot: CatalogFacetSnapshot,
  dimension: 'category' | 'subcategory' | 'rarity' | 'usableOn' | 'metric',
  value: string,
): boolean {
  if (dimension === 'category') {
    return value === 'all' || (snapshot.counts.category.get(value) ?? 0) > 0
  }
  if (dimension === 'subcategory') {
    if (value === 'all') return true
    if (isNoSlotSubcategoryFilter(value)) {
      return (snapshot.counts.subcategory.get('') ?? 0) > 0
    }
    return (snapshot.counts.subcategory.get(value) ?? 0) > 0
  }
  if (dimension === 'rarity') {
    if (value === 'all') return true
    if (value === 'unrated') return (snapshot.counts.rarity.get('') ?? 0) > 0
    return (snapshot.counts.rarity.get(value) ?? 0) > 0
  }
  if (dimension === 'usableOn') {
    return value === 'all' || (snapshot.counts.usableOn.get(value) ?? 0) > 0
  }
  return value === '' || (snapshot.counts.metric.get(value) ?? 0) > 0
}

export function reconcileCatalogQuery(
  query: ItemQuery,
  snapshot: CatalogFacetSnapshot,
  filteredItems: ListItem[],
  metrics: MetricDefinition[],
): ReconcileResult {
  const notes: string[] = []
  let next = { ...query }

  if (next.category !== 'all' && !facetHasValue(snapshot, 'category', next.category)) {
    notes.push(`Category reset to All categories because ${categoryLabel(next.category)} has no matches.`)
    next = { ...next, category: 'all', subcategory: 'all' }
  }
  if (next.subcategory !== 'all' && !facetHasValue(snapshot, 'subcategory', next.subcategory)) {
    notes.push(`Subcategory cleared because "${next.subcategory}" has no matches with the other filters.`)
    next = { ...next, subcategory: 'all' }
  }
  if (next.rarity !== 'all' && !facetHasValue(snapshot, 'rarity', next.rarity)) {
    notes.push(`Rarity reset to All rarities because ${next.rarity} has no matches with the other filters.`)
    next = { ...next, rarity: 'all' }
  }
  if (next.usableOn !== 'all' && !facetHasValue(snapshot, 'usableOn', next.usableOn)) {
    notes.push(
      `Compatible equipment filter cleared because "${next.usableOn}" has no matches with the other filters.`,
    )
    next = { ...next, usableOn: 'all' }
  }
  if (next.metricKey && !facetHasValue(snapshot, 'metric', next.metricKey)) {
    notes.push(
      `Metric cleared because no items in the current slice have ${metrics.find((m) => m.key === next.metricKey)?.label ?? next.metricKey}.`,
    )
    next = { ...next, metricKey: '', sortKey: next.sortKey === next.metricKey ? 'name' : next.sortKey }
  }

  const bisUi = resolveBestInSlotUi(filteredItems, metrics, next)
  if (next.bestInSlot && bisUi.disabled) {
    notes.push(bisUi.disabledReason ?? 'Best in slot was turned off for this slice.')
    next = { ...next, bestInSlot: false }
  }
  if (next.bestInSlot && !next.metricKey) {
    const picked = pickBestInSlotMetric(filteredItems, metrics, CATALOG_COPY.defaultBestInSlotMetric)
    if (picked) {
      next = { ...next, metricKey: picked, sortKey: picked, sortDirection: 'desc' }
    } else {
      next = { ...next, bestInSlot: false }
    }
  }
  if (!next.bestInSlot && next.groupBySlot) {
    next = { ...next, groupBySlot: false }
  }

  return { query: next, notes }
}

export function applyBestInSlotToggle(
  query: ItemQuery,
  bestInSlot: boolean,
  filteredItems: ListItem[],
  metrics: MetricDefinition[],
): Partial<ItemQuery> {
  if (!bestInSlot) {
    return { bestInSlot: false }
  }
  const metricKey =
    query.metricKey || pickBestInSlotMetric(filteredItems, metrics, CATALOG_COPY.defaultBestInSlotMetric)
  if (!metricKey) {
    return { bestInSlot: false }
  }
  return {
    bestInSlot: true,
    metricKey,
    sortKey: metricKey,
    sortDirection: 'desc',
  }
}

export function applyMetricChange(metricKey: string, query: ItemQuery): Partial<ItemQuery> {
  if (!metricKey && query.bestInSlot) {
    return {
      metricKey: '',
      sortKey: 'name',
      sortDirection: 'asc',
      bestInSlot: false,
    }
  }
  return {
    metricKey,
    sortKey: metricKey || 'name',
    sortDirection: metricKey ? 'desc' : 'asc',
  }
}