import { formatDisplayedCurrency } from './currency.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { MetricUnit } from '../../atoms/metricUnit.ts'
import type { MetricValue } from '../../atoms/metricValue.ts'

export function formatMetricValue(value: number, unit: MetricUnit): string {
  if (unit === 'boolean') {
    return value ? 'Yes' : 'No'
  }
  if (unit === 'percent') {
    return `${trimNumber(value)}%`
  }
  if (unit === 'level') {
    return `Lv ${trimNumber(value)}`
  }
  if (unit === 'per_sec') {
    return `${trimNumber(value)}/s`
  }
  if (unit === 'silver') {
    return formatDisplayedCurrency(value)
  }
  return trimNumber(value)
}

export function formatMetricRange(
  metric: MetricValue,
  definition: MetricDefinition | undefined,
): string {
  const unit = definition?.unit ?? 'flat'
  if (metric.base === metric.max) {
    return formatMetricValue(metric.max, unit)
  }
  return `${formatMetricValue(metric.base, unit)} → ${formatMetricValue(metric.max, unit)}`
}

export function trimNumber(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US')
  }
  const fixed = value.toFixed(4)
  return fixed.replace(/\.?0+$/, '') || '0'
}
