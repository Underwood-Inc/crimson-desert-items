import type { MetricValueSource } from './metricValue.ts'

export type SortDirection = 'asc' | 'desc'
export type ColumnSortKey =
  | 'name'
  | 'category'
  | 'slot'
  | 'itemType'
  | 'rarity'
  | 'usableBy'
  | 'usableOn'
  | 'flags'
  | 'acquisitionStatus'
  | 'locationText'
  | 'acquisitionText'
  | 'tamingMethod'
export type SortKey = ColumnSortKey | string

export const RARITY_ORDER = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const
export const COLUMN_SORT_KEYS: ColumnSortKey[] = [
  'name',
  'category',
  'slot',
  'itemType',
  'rarity',
  'usableBy',
  'usableOn',
  'flags',
  'acquisitionStatus',
  'locationText',
  'acquisitionText',
  'tamingMethod',
]

export type DlcFilter = 'all' | 'dlc' | 'base'
export type QuestFilter = 'all' | 'quest' | 'other'
export type CharacterFilter = 'all' | 'Kliff' | 'Damiane' | 'Oongka' | 'unrestricted'
export type AcquisitionStatusFilter = 'all' | 'specific_source' | 'generic_taming_only' | 'unknown'

/** Filter by verified Abyss Gear equipment compatibility, or `all`. */
export type UsableOnFilter = 'all' | string

export interface ItemQuery {
  search: string
  category: string
  subcategory: string
  rarity: string
  usableOn: UsableOnFilter
  character: CharacterFilter
  dlc: DlcFilter
  quest: QuestFilter
  acquisitionStatus: AcquisitionStatusFilter
  metricKey: string
  valueSource: MetricValueSource
  sortKey: SortKey
  sortDirection: SortDirection
  bestInSlot: boolean
  groupBySlot: boolean
}
