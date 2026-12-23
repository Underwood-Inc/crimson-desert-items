import { formatMetricValue } from './metricFormat.ts'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'

export type CompareTone = 'better' | 'worse' | 'same' | 'missing' | 'neutral'
export type CompareDirection = 'up' | 'down' | 'same' | 'mixed' | 'none'

export interface CompareCell {
  text: string
  unit?: MetricDefinition['unit']
  value?: number | null
  tone: CompareTone
  direction: CompareDirection
  mark: string
}

export interface CompareRow {
  key: string
  label: string
  cells: CompareCell[]
}

export interface CompareColumn {
  id: string
  label: string
  active: boolean
}

export interface CompareModel {
  columns: CompareColumn[]
  rows: CompareRow[]
}

function metricScore(
  item: ItemRecord,
  key: string,
): number | null {
  const value = item.metrics[key]
  return value ? value.max : null
}

function directionFor(value: number | null, values: Array<number | null>): CompareDirection {
  if (value == null) return 'none'
  const present = values.filter((entry): entry is number => entry != null)
  if (present.length < 2) return 'none'
  const highest = Math.max(...present)
  const lowest = Math.min(...present)
  if (highest === lowest) return 'same'
  if (value === highest) return 'up'
  if (value === lowest) return 'down'
  return 'mixed'
}

function markFor(direction: CompareDirection): string {
  if (direction === 'up') return '↑'
  if (direction === 'down') return '↓'
  if (direction === 'same') return '='
  if (direction === 'mixed') return '·'
  return ''
}

function toneFor(
  value: number | null,
  values: Array<number | null>,
  higherIsBetter: boolean,
): CompareTone {
  if (value == null) return 'missing'
  const present = values.filter((entry): entry is number => entry != null)
  if (present.length < 2) return 'neutral'
  const best = higherIsBetter ? Math.max(...present) : Math.min(...present)
  const worst = higherIsBetter ? Math.min(...present) : Math.max(...present)
  if (best === worst) return 'same'
  if (value === best) return 'better'
  if (value === worst) return 'worse'
  return 'neutral'
}

export function buildMetricComparison(
  items: ItemRecord[],
  metricsByKey: Map<string, MetricDefinition>,
  activeId: string,
): CompareModel {
  const keys = [...new Set(items.flatMap((item) => Object.keys(item.metrics)))].sort((left, right) => {
    const leftLabel = metricsByKey.get(left)?.label ?? left
    const rightLabel = metricsByKey.get(right)?.label ?? right
    return leftLabel.localeCompare(rightLabel)
  })

  const metricRows = keys.map((key) => {
    const definition = metricsByKey.get(key)
    const values = items.map((item) => metricScore(item, key))
    return {
      key,
      label: definition?.label ?? key,
      cells: items.map((_item, index) => {
        const value = values[index] ?? null
        const direction = directionFor(value, values)
        return {
          text: value == null ? '—' : formatMetricValue(value, definition?.unit ?? 'flat'),
          unit: definition?.unit ?? 'flat',
          value,
          tone: toneFor(value, values, definition?.higherIsBetter ?? true),
          direction,
          mark: markFor(direction),
        }
      }),
    }
  })

  const effectNames = [...new Set(items.flatMap((item) => item.effects.map((effect) => effect.name)))].sort(
    (left, right) => left.localeCompare(right),
  )
  const effectRows = effectNames.map((name) => {
    const present = items.map((item) => item.effects.some((effect) => effect.name === name))
    const presentCount = present.filter(Boolean).length
    return {
      key: `effect-${name}`,
      label: name,
      cells: present.map((hasEffect) => ({
        text: hasEffect ? 'Yes' : '—',
        tone: (!hasEffect
          ? 'missing'
          : presentCount === items.length
            ? 'same'
            : 'better') as CompareTone,
        direction: 'none' as const,
        mark: '',
      })),
    }
  })

  return {
    columns: items.map((item) => ({
      id: item.id,
      label: item.name,
      active: item.id === activeId,
    })),
    rows: [...metricRows, ...effectRows],
  }
}
