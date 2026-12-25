import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { MetricUnit } from '../../atoms/metricUnit.ts'
import type { MetricValue } from '../../atoms/metricValue.ts'
import { metricGroupLabel } from '../catalog/categoryLabels.ts'
import { formatMetricValue } from '../catalog/metricFormat.ts'
import { humanizeStoredStatLabel } from '../catalog/presentationCopy.ts'
import type { CompareDirection } from '../catalog/compareItems.ts'

export type StatRowKind = 'numeric' | 'trait' | 'prose'

export type StatValueDisplay = 'single' | 'range'

export interface PresentedStatValue {
  display: StatValueDisplay
  singleText: string
  baseText: string
  maxText: string
  baseNumeric: number | null
  maxNumeric: number | null
  deltaText: string | null
  /** Numeric delta when `deltaText` is set (e.g. copper for silver metric deltas). */
  deltaNumeric: number | null
  fillRatio: number | null
  unit: MetricUnit
}

export interface StatCue {
  mark: string
  tone: 'up' | 'down' | 'same' | 'mixed'
}

export interface PresentedStatRow {
  id: string
  label: string
  kind: StatRowKind
  isPrimary: boolean
  groupKey: string
  value: PresentedStatValue
  cue?: StatCue
  refinementDelta?: string | null
}

export interface PresentedStatGroup {
  key: string
  /** Omitted when only one group is shown so compact items stay tight. */
  label: string | null
  rows: PresentedStatRow[]
}

const PRIMARY_LABELS = new Set(
  ['attack', 'defense', 'health', 'stamina'].map((entry) => entry.toLowerCase()),
)

const METRIC_GROUP_ORDER = [
  'combat',
  'offense_bonus',
  'defense',
  'resistance',
  'immunity',
  'sustain',
  'mobility',
  'mount',
  'gathering',
  'crafting',
  'economy',
  'gear',
  'exploration',
  'progression',
  'misc',
] as const

const LABEL_GROUP_HINTS: Array<{ match: RegExp; group: string }> = [
  { match: /^(attack|critical|guard rate|hit)/i, group: 'combat' },
  { match: /^(defense|defence|guard)/i, group: 'defense' },
  { match: /resistance|immunity|ward/i, group: 'resistance' },
  { match: /^(health|stamina|breath|spirit|siphon|regen|cost)/i, group: 'sustain' },
  { match: /^(movement|acceleration|handling|jump)/i, group: 'mobility' },
  { match: /speed/i, group: 'mobility' },
  { match: /gather|logging|mining|butchering|fishing/i, group: 'gathering' },
  { match: /craft|alchemy|processing|training/i, group: 'crafting' },
  { match: /silver|price|sell|buy|trade/i, group: 'economy' },
  { match: /socket|gear|slot|weight|durability/i, group: 'gear' },
]

function groupSortIndex(groupKey: string): number {
  const index = METRIC_GROUP_ORDER.indexOf(groupKey as (typeof METRIC_GROUP_ORDER)[number])
  return index >= 0 ? index : METRIC_GROUP_ORDER.length
}

function normalizeLabel(label: string): string {
  return humanizeStoredStatLabel(label.trim())
}

function isPrimaryStat(metricKey: string | undefined, label: string): boolean {
  const key = metricKey?.toLowerCase() ?? ''
  if (PRIMARY_LABELS.has(key)) return true
  const normalized = label.trim().toLowerCase()
  return PRIMARY_LABELS.has(normalized)
}

function inferGroupFromLabel(label: string): string {
  const text = normalizeLabel(label)
  for (const hint of LABEL_GROUP_HINTS) {
    if (hint.match.test(text)) return hint.group
  }
  return 'misc'
}

function parseNumberToken(token: string): number | null {
  const cleaned = token.trim().replace(/,/g, '').replace(/%$/, '')
  if (!cleaned || cleaned === '—' || cleaned === '-') return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

export function parseScalingStatText(value: string): {
  baseText: string
  maxText: string
  baseNumeric: number | null
  maxNumeric: number | null
} {
  const text = value.trim()
  const arrowMatch = text.match(/^(.+?)\s*(?:→|->)\s*(.+)$/u)
  if (arrowMatch?.[1] && arrowMatch[2]) {
    const baseText = arrowMatch[1].trim()
    const maxText = arrowMatch[2].trim()
    return {
      baseText,
      maxText,
      baseNumeric: parseNumberToken(baseText),
      maxNumeric: parseNumberToken(maxText),
    }
  }
  return {
    baseText: text,
    maxText: text,
    baseNumeric: parseNumberToken(text),
    maxNumeric: parseNumberToken(text),
  }
}

export function buildPresentedValue(
  base: number,
  max: number,
  unit: MetricUnit,
): PresentedStatValue {
  const baseText = formatMetricValue(base, unit)
  const maxText = formatMetricValue(max, unit)
  if (base === max || (Number.isFinite(base) && Number.isFinite(max) && baseText === maxText)) {
    return {
      display: 'single',
      singleText: maxText,
      baseText,
      maxText,
      baseNumeric: base,
      maxNumeric: max,
      deltaText: null,
      deltaNumeric: null,
      fillRatio: null,
      unit,
    }
  }
  const deltaNumeric = max - base
  const deltaText =
    Number.isFinite(deltaNumeric) && deltaNumeric !== 0
      ? `${deltaNumeric > 0 ? '+' : ''}${formatMetricValue(deltaNumeric, unit)}`
      : null
  const fillRatio =
    max > 0 && Number.isFinite(base) && Number.isFinite(max)
      ? Math.max(0, Math.min(1, base / max))
      : null
  return {
    display: 'range',
    singleText: maxText,
    baseText,
    maxText,
    baseNumeric: base,
    maxNumeric: max,
    deltaText,
    deltaNumeric: deltaText != null ? deltaNumeric : null,
    fillRatio,
    unit,
  }
}

export function buildPresentedValueFromText(
  valueText: string,
  unit: MetricUnit = 'flat',
): PresentedStatValue {
  const parsed = parseScalingStatText(valueText)
  if (parsed.baseNumeric != null && parsed.maxNumeric != null) {
    if (parsed.baseNumeric === parsed.maxNumeric && parsed.baseText === parsed.maxText) {
      return {
        display: 'single',
        singleText: parsed.maxText,
        baseText: parsed.baseText,
        maxText: parsed.maxText,
        baseNumeric: parsed.baseNumeric,
        maxNumeric: parsed.maxNumeric,
        deltaText: null,
        deltaNumeric: null,
        fillRatio: null,
        unit,
      }
    }
    return buildPresentedValue(parsed.baseNumeric, parsed.maxNumeric, unit)
  }
  const display = parsed.baseText === parsed.maxText ? 'single' : 'range'
  return {
    display,
    singleText: display === 'single' ? parsed.maxText : parsed.maxText,
    baseText: parsed.baseText,
    maxText: parsed.maxText,
    baseNumeric: parsed.baseNumeric,
    maxNumeric: parsed.maxNumeric,
    deltaText: display === 'range' ? null : null,
    deltaNumeric: null,
    fillRatio: null,
    unit,
  }
}

function finalizeGroups(rows: PresentedStatRow[], showGroupHeaders: boolean | 'auto'): PresentedStatGroup[] {
  const groupKeys = [...new Set(rows.map((row) => row.groupKey))]
  const multipleGroups = groupKeys.length > 1
  const useHeaders = showGroupHeaders === 'auto' ? multipleGroups : showGroupHeaders

  const grouped = new Map<string, PresentedStatRow[]>()
  for (const row of rows) {
    const bucket = grouped.get(row.groupKey) ?? []
    bucket.push(row)
    grouped.set(row.groupKey, bucket)
  }

  return [...grouped.entries()]
    .sort(([left], [right]) => groupSortIndex(left) - groupSortIndex(right))
    .map(([key, groupRows]) => {
      const sortedRows = [...groupRows].sort((left, right) => {
        if (left.isPrimary !== right.isPrimary) return left.isPrimary ? -1 : 1
        return left.label.localeCompare(right.label)
      })
      return {
        key,
        label: useHeaders ? metricGroupLabel(key) : null,
        rows: sortedRows,
      }
    })
}

export interface PresentCatalogMetricsInput {
  metrics: Record<string, MetricValue>
  metricsByKey: Map<string, MetricDefinition>
  metricCues?: Record<string, StatCue>
  excludeKeys?: Set<string>
  showGroupHeaders?: boolean | 'auto'
}

export function presentCatalogMetrics({
  metrics,
  metricsByKey,
  metricCues,
  excludeKeys,
  showGroupHeaders = 'auto',
}: PresentCatalogMetricsInput): PresentedStatGroup[] {
  const rows: PresentedStatRow[] = []
  for (const [key, value] of Object.entries(metrics)) {
    if (excludeKeys?.has(key)) continue
    const definition = metricsByKey.get(key)
    const unit = definition?.unit ?? 'flat'
    const label =
      key === 'price' ? 'Silver Price' : normalizeLabel(definition?.label ?? key)
    const groupKey = definition?.group ?? inferGroupFromLabel(label)
    rows.push({
      id: key,
      label,
      kind: 'numeric',
      isPrimary: isPrimaryStat(key, label),
      groupKey,
      value: buildPresentedValue(value.base, value.max, unit),
      cue: metricCues?.[key],
    })
  }
  return finalizeGroups(rows, showGroupHeaders)
}

export interface StatChipInput {
  label: string
  value: string
  valueKind?: 'price' | 'text'
}

export function chipLooksLikeNumericStat(chip: StatChipInput): boolean {
  if (chip.valueKind === 'price') return false
  if (/^(buy|sell|price|stock)$/i.test(chip.label.trim())) return false
  const value = chip.value.trim()
  if (!value) return false
  if (parseScalingStatText(value).baseNumeric != null) return true
  return /^[+-]?\d/.test(value) || /→|->/.test(value) || /^lv\.?\s*\d/i.test(value)
}

export function presentStatChips(
  chips: StatChipInput[],
  options: { showGroupHeaders?: boolean | 'auto' } = {},
): PresentedStatGroup[] {
  const rows = chips
    .filter(chipLooksLikeNumericStat)
    .map((chip, index) => {
      const label = normalizeLabel(chip.label)
      return {
        id: `chip-${index}-${label}`,
        label,
        kind: 'numeric' as const,
        isPrimary: isPrimaryStat(undefined, label),
        groupKey: inferGroupFromLabel(label),
        value: buildPresentedValueFromText(chip.value),
      }
    })
  return finalizeGroups(rows, options.showGroupHeaders ?? 'auto')
}

export interface RefinementStatInput {
  label: string
  value: string
  delta?: string | null
}

export function presentRefinementStats(
  stats: RefinementStatInput[],
  options: { showGroupHeaders?: boolean | 'auto' } = {},
): PresentedStatGroup[] {
  const rows = stats
    .filter((stat) => stat.label.trim() || stat.value.trim())
    .map((stat, index) => {
      const label = normalizeLabel(stat.label)
      return {
        id: `refine-${index}-${label}`,
        label,
        kind: 'numeric' as const,
        isPrimary: isPrimaryStat(undefined, label),
        groupKey: inferGroupFromLabel(label),
        value: buildPresentedValueFromText(stat.value),
        refinementDelta: stat.delta ?? null,
      }
    })
  return finalizeGroups(rows, options.showGroupHeaders ?? 'auto')
}

export interface CompareItemMetricsInput {
  itemId: string
  metrics: Record<string, MetricValue>
}

export interface CompareMetricBoardRow extends PresentedStatRow {
  cells: Array<{
    itemId: string
    value: PresentedStatValue
    cue?: StatCue
  }>
}

export interface CompareMetricBoardGroup {
  key: string
  label: string | null
  rows: CompareMetricBoardRow[]
}

export function presentCompareMetricBoard(
  items: CompareItemMetricsInput[],
  metricsByKey: Map<string, MetricDefinition>,
  cuesByItemAndKey: Record<string, Record<string, StatCue>> = {},
): CompareMetricBoardGroup[] {
  const sharedKeys = items
    .map((item) => new Set(Object.keys(item.metrics)))
    .reduce<string[] | null>((shared, keys) => {
      if (shared == null) return [...keys]
      return shared.filter((key) => keys.has(key))
    }, null) ?? []

  const flatRows: CompareMetricBoardRow[] = sharedKeys
    .filter((key) => key !== 'sockets')
    .sort((left, right) => {
      const leftLabel = metricsByKey.get(left)?.label ?? left
      const rightLabel = metricsByKey.get(right)?.label ?? right
      return leftLabel.localeCompare(rightLabel)
    })
    .map((key) => {
      const definition = metricsByKey.get(key)
      const unit = definition?.unit ?? 'flat'
      const label = key === 'price' ? 'Silver Price' : normalizeLabel(definition?.label ?? key)
      const groupKey = definition?.group ?? inferGroupFromLabel(label)
      const cells = items.map((item) => {
        const metric = item.metrics[key]
        const value = metric
          ? buildPresentedValue(metric.base, metric.max, unit)
          : {
              display: 'single' as const,
              singleText: '—',
              baseText: '—',
              maxText: '—',
              baseNumeric: null,
              maxNumeric: null,
              deltaText: null,
              deltaNumeric: null,
              fillRatio: null,
              unit,
            }
        return {
          itemId: item.itemId,
          value,
          cue: cuesByItemAndKey[item.itemId]?.[key],
        }
      })
      const lead = cells.find((cell) => cell.value.display !== 'single' || cell.value.singleText !== '—') ?? cells[0]
      return {
        id: key,
        label,
        kind: 'numeric',
        isPrimary: isPrimaryStat(key, label),
        groupKey,
        value: lead?.value ?? buildPresentedValue(0, 0, unit),
        cells,
      }
    })

  const groupMap = new Map<string, CompareMetricBoardRow[]>()
  for (const row of flatRows) {
    const bucket = groupMap.get(row.groupKey) ?? []
    bucket.push(row)
    groupMap.set(row.groupKey, bucket)
  }

  const multiple = groupMap.size > 1
  return [...groupMap.entries()]
    .sort(([left], [right]) => groupSortIndex(left) - groupSortIndex(right))
    .map(([key, rows]) => ({
      key,
      label: multiple ? metricGroupLabel(key) : null,
      rows: [...rows].sort((left, right) => {
        if (left.isPrimary !== right.isPrimary) return left.isPrimary ? -1 : 1
        return left.label.localeCompare(right.label)
      }),
    }))
}

export function directionToCue(direction: CompareDirection, mark: string): StatCue | undefined {
  if (!mark || direction === 'none') return undefined
  if (direction === 'up' || direction === 'down' || direction === 'same' || direction === 'mixed') {
    return { mark, tone: direction }
  }
  return undefined
}

export function buildRadarScaleTooltipCopy(
  axes: Array<{ label: string; max: number }>,
  omitted: Array<{ label: string }>,
  intro: string,
  omittedIntro: string,
): string {
  const lines = [intro]
  if (axes.length > 0) {
    lines.push(
      axes.map((axis) => `${axis.label}: 0–${axis.max.toLocaleString('en-US')}`).join('\n'),
    )
  }
  if (omitted.length > 0) {
    lines.push(`${omittedIntro} ${omitted.map((entry) => entry.label).join(', ')}.`)
  }
  return lines.join('\n\n')
}