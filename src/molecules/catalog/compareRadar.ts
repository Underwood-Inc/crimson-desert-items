import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'

export type MetricScaleRule = 'max_refined' | 'max_present' | 'unscalable'

export interface MetricScale {
  max: number | null
  rule: MetricScaleRule
}

export interface RadarComparison {
  axes: Array<{ key: string; label: string; max: number }>
  series: Array<{ id: string; label: string; values: Record<string, number | null> }>
  omitted: Array<{ key: string; label: string; reason: string }>
  rules: Array<{ key: string; label: string; rule: MetricScaleRule; max: number | null }>
}

const SERIES_COLORS = ['#edae49', '#6495ed', '#5dcc6a']

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length] ?? '#edae49'
}

export function radarScaleMax(
  databaseMax: number | null | undefined,
  comparedMax: number | null,
): number | null {
  const stored = databaseMax != null && Number.isFinite(databaseMax) && databaseMax > 0 ? databaseMax : null
  const compared = comparedMax != null && Number.isFinite(comparedMax) && comparedMax > 0 ? comparedMax : null
  if (stored == null) return compared
  if (compared != null && compared > stored) return compared
  return stored
}

export function buildRadarComparison(
  items: ItemRecord[],
  metricsByKey: Map<string, MetricDefinition>,
  databaseScales: Record<string, { max: number | null }> = {},
): RadarComparison {
  const sharedKeys = items
    .map((item) => new Set(Object.keys(item.metrics)))
    .reduce<string[] | null>((shared, keys) => {
      if (shared == null) return [...keys]
      return shared.filter((key) => keys.has(key))
    }, null) ?? []

  const axes: RadarComparison['axes'] = []
  const omitted: RadarComparison['omitted'] = []
  const rules: RadarComparison['rules'] = []

  for (const key of sharedKeys.sort((left, right) => {
    const leftLabel = metricsByKey.get(left)?.label ?? left
    const rightLabel = metricsByKey.get(right)?.label ?? right
    return leftLabel.localeCompare(rightLabel)
  })) {
    const label = metricsByKey.get(key)?.label ?? key
    const storedMaxima = items
      .map((item) => item.metrics[key]?.max)
      .filter((value): value is number => value != null && Number.isFinite(value))
    const comparedMax = storedMaxima.length > 0 ? Math.max(...storedMaxima) : null
    const max = radarScaleMax(databaseScales[key]?.max, comparedMax)
    const rule: MetricScaleRule = max != null && max > 0 ? 'max_refined' : 'unscalable'
    rules.push({ key, label, rule, max })
    if (max == null || max <= 0) {
      omitted.push({
        key,
        label,
        reason: 'No positive maximum is stored for this metric.',
      })
      continue
    }
    axes.push({ key, label, max })
  }

  return {
    axes,
    omitted,
    rules,
    series: items.map((item) => ({
      id: item.id,
      label: item.name,
      values: Object.fromEntries(
        axes.map((axis) => [axis.key, item.metrics[axis.key]?.max ?? null]),
      ),
    })),
  }
}
