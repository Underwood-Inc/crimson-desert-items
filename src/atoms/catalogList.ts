import type { AbyssUsableOn, PetMountAcquisition } from './itemRecord.ts'
import type { MetricValue } from './metricValue.ts'

export interface CatalogMeta {
  schemaVersion: string
  itemCount: number
}

export interface ListItem {
  id: string
  name: string
  category: string
  subcategory: string | null
  rarity: string | null
  tier: string | null
  icon: string | null
  usableBy: string[]
  /** Abyss Gear equipment compatibility; null when not abyss_gear or unknown. */
  usableOn: AbyssUsableOn
  isDlc: boolean
  isQuestReward: boolean
  metricBase: number | null
  metricMax: number | null
  metrics: Record<string, MetricValue>
  categoryLabel: string
  slotLabel: string
  itemTypeLabel: string
  petMountAcquisition: PetMountAcquisition | null
}

export type GroupLevel = 'category' | 'slot' | 'itemType'

export interface RarityBreakdown {
  rarity: string
  count: number
}

export interface GroupSummary {
  key: string
  label: string
  count: number
  rarities: RarityBreakdown[]
  unrated: number
}

export interface DrillPath {
  category: string | null
  slot: string | null
  itemType: string | null
}

export type ListRow =
  | { kind: 'group'; id: string; label: string; count: number }
  | { kind: 'item'; id: string; item: ListItem; rank: number | null }
