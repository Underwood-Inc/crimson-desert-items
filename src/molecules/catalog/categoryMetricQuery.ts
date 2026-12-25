import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { CATALOG_COPY } from './catalogCopy.ts'

export type CategoryMetricCounts = Record<string, Record<string, number>>

export function metricCountForCategory(
  counts: CategoryMetricCounts,
  category: string,
  metricKey: string,
): number {
  if (category === 'all') return 0
  return counts[category]?.[metricKey] ?? 0
}

/** Metrics that have at least one sortable value in the selected category (or globally for "all"). */
export function metricsAvailableForCategory(
  metrics: MetricDefinition[],
  counts: CategoryMetricCounts,
  category: string,
): MetricDefinition[] {
  if (category === 'all') {
    return metrics.filter((metric) => metric.itemCount > 0)
  }
  const bucket = counts[category]
  if (!bucket) return []
  return metrics.filter((metric) => (bucket[metric.key] ?? 0) > 0)
}

export function primaryMetricKeyForCategory(
  metrics: MetricDefinition[],
  counts: CategoryMetricCounts,
  category: string,
): string {
  const available = metricsAvailableForCategory(metrics, counts, category)
  if (available.length === 0) return ''
  const sorted = [...available].sort((left, right) => {
    const leftCount =
      category === 'all' ? left.itemCount : (counts[category]?.[left.key] ?? 0)
    const rightCount =
      category === 'all' ? right.itemCount : (counts[category]?.[right.key] ?? 0)
    if (rightCount !== leftCount) return rightCount - leftCount
    return left.label.localeCompare(right.label)
  })
  if (category === 'mounts' && sorted.some((metric) => metric.key === 'health')) {
    return 'health'
  }
  return sorted[0]?.key ?? ''
}

export function categoryHasSortableMetrics(
  metrics: MetricDefinition[],
  counts: CategoryMetricCounts,
  category: string,
): boolean {
  return metricsAvailableForCategory(metrics, counts, category).length > 0
}

export function isMetricValidForCategory(
  metricKey: string,
  counts: CategoryMetricCounts,
  category: string,
  metrics: MetricDefinition[],
): boolean {
  if (!metricKey) return true
  if (category === 'all') {
    return metrics.some((metric) => metric.key === metricKey && metric.itemCount > 0)
  }
  return metricCountForCategory(counts, category, metricKey) > 0
}

export function mergeCategoryMetricPatch(
  current: ItemQuery,
  patch: Partial<ItemQuery>,
  metrics: MetricDefinition[],
  counts: CategoryMetricCounts,
): Partial<ItemQuery> {
  const nextCategory = patch.category ?? current.category
  if (patch.category === undefined || patch.category === current.category) {
    return patch
  }

  const merged: Partial<ItemQuery> = { ...patch }
  const available = metricsAvailableForCategory(metrics, counts, nextCategory)
  if (available.length === 0) {
    merged.metricKey = ''
    if (current.bestInSlot) {
      merged.sortKey = 'name'
      merged.sortDirection = 'asc'
    }
    return merged
  }

  const metricStillValid = isMetricValidForCategory(
    current.metricKey,
    counts,
    nextCategory,
    metrics,
  )
  if (!metricStillValid) {
    const primary = primaryMetricKeyForCategory(metrics, counts, nextCategory)
    merged.metricKey = primary
    if (current.bestInSlot || current.metricKey) {
      merged.sortKey = primary || 'name'
      merged.sortDirection = primary ? 'desc' : current.sortDirection
    }
  }
  return merged
}

export interface EffectiveCatalogQuery {
  query: ItemQuery
  /** User asked for best-in-slot but the category has no metrics to rank by. */
  bestInSlotSuspended: boolean
}

export function resolveEffectiveCatalogQuery(
  query: ItemQuery,
  metrics: MetricDefinition[],
  counts: CategoryMetricCounts,
): EffectiveCatalogQuery {
  if (!query.bestInSlot) {
    return { query, bestInSlotSuspended: false }
  }
  if (
    !categoryHasSortableMetrics(metrics, counts, query.category) ||
    !query.metricKey ||
    !isMetricValidForCategory(query.metricKey, counts, query.category, metrics)
  ) {
    return {
      query: { ...query, bestInSlot: false },
      bestInSlotSuspended: true,
    }
  }
  return { query, bestInSlotSuspended: false }
}

export function defaultBestInSlotMetricKey(
  metrics: MetricDefinition[],
  counts: CategoryMetricCounts,
  category: string,
): string {
  const primary = primaryMetricKeyForCategory(metrics, counts, category)
  return primary || CATALOG_COPY.defaultBestInSlotMetric
}