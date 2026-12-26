import { itemSubcategoryMatchesFilter } from './catalogNavigationState.ts'
import { categoryLabel, itemTypeLabel, slotGroupKey, slotGroupLabel } from './categoryLabels.ts'
import { CATALOG_COPY } from './catalogCopy.ts'
import { formatIntegerForDisplay } from './presentationCopy.ts'
import type { DrillPath, GroupLevel, GroupSummary, ListItem, ListRow, RarityBreakdown } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import { RARITY_ORDER } from '../../atoms/catalogQuery.ts'

export const DEFAULT_QUERY: ItemQuery = {
  search: '',
  category: 'all',
  subcategory: 'all',
  rarity: 'all',
  usableOn: 'all',
  character: 'all',
  dlc: 'all',
  quest: 'all',
  acquisitionStatus: 'all',
  metricKey: '',
  valueSource: 'max',
  sortKey: 'name',
  sortDirection: 'asc',
  bestInSlot: false,
  groupBySlot: true,
}

export function buildListRows(items: ListItem[], query: ItemQuery): ListRow[] {
  if (!(query.bestInSlot && query.groupBySlot)) {
    return items.map((item, index) => ({
      kind: 'item',
      id: item.id,
      item,
      rank: query.bestInSlot ? index + 1 : null,
    }))
  }

  const rows: ListRow[] = []
  let currentSlot = ''
  let slotCount = 0
  let slotStart = 0

  const flushCount = (start: number, count: number) => {
    const header = rows[start]
    if (header && header.kind === 'group') {
      header.count = count
    }
  }

  for (const item of items) {
    if (item.slotLabel !== currentSlot) {
      if (currentSlot) {
        flushCount(slotStart, slotCount)
      }
      currentSlot = item.slotLabel
      slotCount = 0
      slotStart = rows.length
      rows.push({
        kind: 'group',
        id: `group-${currentSlot}`,
        label: currentSlot,
        count: 0,
      })
    }
    slotCount += 1
    rows.push({
      kind: 'item',
      id: item.id,
      item,
      rank: slotCount,
    })
  }

  if (currentSlot) {
    flushCount(slotStart, slotCount)
  }

  return rows
}

export const EMPTY_DRILL: DrillPath = {
  category: null,
  slot: null,
  itemType: null,
}

export function drillLevel(drill: DrillPath): GroupLevel | 'items' {
  if (!drill.category) return 'category'
  if (drill.slot === null) return 'slot'
  if (drill.itemType === null) return 'itemType'
  return 'items'
}

export function scopeItems(
  items: ListItem[],
  drill: DrillPath,
  query?: Pick<ItemQuery, 'category' | 'subcategory'>,
): ListItem[] {
  return items.filter((item) => {
    if (drill.category && item.category !== drill.category) return false
    if (drill.slot !== null && slotGroupKey(item.subcategory) !== drill.slot) return false
    if (drill.itemType !== null && (item.tier ?? '') !== drill.itemType) return false
    if (query?.category && query.category !== 'all' && item.category !== query.category) {
      return false
    }
    if (query?.subcategory && query.subcategory !== 'all') {
      if (!itemSubcategoryMatchesFilter(item.subcategory, query.subcategory)) return false
    }
    return true
  })
}

function rarityBreakdown(items: ListItem[]): { rarities: RarityBreakdown[]; unrated: number } {
  const counts = new Map<string, number>()
  let unrated = 0
  for (const item of items) {
    if (!item.rarity) {
      unrated += 1
      continue
    }
    counts.set(item.rarity, (counts.get(item.rarity) ?? 0) + 1)
  }
  const rarities: RarityBreakdown[] = RARITY_ORDER.filter((rarity) => counts.has(rarity)).map(
    (rarity) => ({
      rarity,
      count: counts.get(rarity) ?? 0,
    }),
  )
  for (const [rarity, count] of counts) {
    if (!RARITY_ORDER.includes(rarity as (typeof RARITY_ORDER)[number])) {
      rarities.push({ rarity, count })
    }
  }
  return { rarities, unrated }
}

export function summarizeGroups(items: ListItem[], level: GroupLevel): GroupSummary[] {
  const groups = new Map<string, ListItem[]>()
  for (const item of items) {
    const key =
      level === 'category'
        ? item.category
        : level === 'slot'
          ? slotGroupKey(item.subcategory)
          : (item.tier ?? '')
    const bucket = groups.get(key)
    if (bucket) bucket.push(item)
    else groups.set(key, [item])
  }

  return [...groups.entries()]
    .map(([key, groupItems]) => {
      const sample = groupItems[0]
      const label =
        level === 'category'
          ? categoryLabel(key)
          : level === 'slot'
            ? slotGroupLabel(key || null)
            : itemTypeLabel(key || null)
      const breakdown = rarityBreakdown(groupItems)
      return {
        key,
        label: sample && level === 'category' ? sample.categoryLabel : label,
        count: groupItems.length,
        rarities: breakdown.rarities,
        unrated: breakdown.unrated,
      }
    })
    .sort((left, right) => left.label.localeCompare(right.label))
}

export interface ResultSummaryInput {
  catalogCount: number
  matchedFilters: number
  listed: number
  withMetric: number
  metricLabel: string | null
  valueSourceLabel: string
  bestInSlot: boolean
  bestInSlotSuspended: boolean
  groupBySlot: boolean
  slotGroupCount: number
}

export function buildResultSummaryHeadline(input: ResultSummaryInput): string {
  const label = 'Filter summary'
  if (input.listed < input.matchedFilters) {
    return `${label} · ${formatIntegerForDisplay(input.listed)} of ${formatIntegerForDisplay(input.matchedFilters)} shown`
  }
  if (input.matchedFilters < input.catalogCount) {
    return `${label} · ${formatIntegerForDisplay(input.matchedFilters)} of ${formatIntegerForDisplay(input.catalogCount)} shown`
  }
  return label
}

export function buildResultSummary(input: ResultSummaryInput): string[] {
  if (input.matchedFilters === 0 || input.listed === 0) return []

  const lines: string[] = []

  if (input.matchedFilters !== input.catalogCount) {
    lines.push(
      `${formatIntegerForDisplay(input.matchedFilters)} ${input.matchedFilters === 1 ? 'item matches' : 'items match'} the current search and filters before the metric restriction.`,
    )
  }

  if (input.metricLabel) {
    const missing = input.matchedFilters - input.withMetric
    lines.push(
      `${formatIntegerForDisplay(input.withMetric)} of those items have ${input.metricLabel}. ${formatIntegerForDisplay(missing)} do not.`,
    )
  }

  if (input.bestInSlotSuspended) {
    lines.push(CATALOG_COPY.bestInSlotSuspendedNoMetrics)
  }

  if (input.bestInSlot && !input.bestInSlotSuspended && input.metricLabel) {
    const excluded = input.matchedFilters - input.listed
    lines.push(
      `Best in slot lists only items that have ${input.metricLabel}, ranked by ${input.valueSourceLabel}. ${formatIntegerForDisplay(excluded)} ${excluded === 1 ? 'item was' : 'items were'} excluded because they do not have that metric.`,
    )
  }

  if (input.bestInSlot && !input.bestInSlotSuspended && input.groupBySlot) {
    lines.push(
      `Group by slot places the ${formatIntegerForDisplay(input.listed)} listed ${input.listed === 1 ? 'item' : 'items'} into ${formatIntegerForDisplay(input.slotGroupCount)} slot ${input.slotGroupCount === 1 ? 'group' : 'groups'}. Grouping does not remove items.`,
    )
  }

  if (input.bestInSlot && !input.bestInSlotSuspended) {
    lines.push(
      'To broaden the results, turn off Best in slot, choose a metric that more items have, or clear the search and filters.',
    )
  } else if (input.matchedFilters < input.catalogCount) {
    lines.push('To broaden the results, clear the search and filters.')
  }

  return lines
}
