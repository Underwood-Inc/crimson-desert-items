export type MetricUnit =
  | 'flat'
  | 'level'
  | 'percent'
  | 'per_sec'
  | 'count'
  | 'silver'
  | 'boolean'

export interface MetricDefinition {
  key: string
  label: string
  unit: MetricUnit
  group: string
  higherIsBetter: boolean
  itemCount: number
}

export interface MetricValue {
  base: number
  max: number
}

export interface ItemEffect {
  name: string
  category: string
}

export interface CraftMaterial {
  name: string
  quantity: number
}

export interface RefinementLevel {
  level: number
  stats: Record<string, number>
  price: number | null
  materials: CraftMaterial[]
}

export interface DropEnemy {
  enemy: string
  rate: string
}

export interface Acquisition {
  type: string
  summary: string
  station?: string | null
  blueprint?: string | null
  materials?: CraftMaterial[]
  vendors?: string[]
  vendorCount?: number
  enemies?: DropEnemy[]
  quests?: string[]
  locations?: string[]
  objects?: string[]
  containers?: string[]
  operations?: string[]
  npcs?: string[]
  characters?: string[]
  items?: string[]
}

export interface AbyssGearInfo {
  sockets: number
  preSlotted: Array<{ name: string; effect: string }>
}

export interface ItemFlags {
  isDlc: boolean
  isQuestReward: boolean
}

export interface ItemRecord {
  id: string
  name: string
  category: string
  subcategory: string | null
  rarity: string | null
  tier: string | null
  usableBy: string[]
  summary: string
  icon: string | null
  metrics: Record<string, MetricValue>
  effects: ItemEffect[]
  abyssGear: AbyssGearInfo | null
  refinement: RefinementLevel[]
  acquisition: Acquisition[]
  flags: ItemFlags
}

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
  isDlc: boolean
  isQuestReward: boolean
  metricBase: number | null
  metricMax: number | null
  categoryLabel: string
  slotLabel: string
}

export type MetricValueSource = 'base' | 'max'
export type SortDirection = 'asc' | 'desc'
export type SortKey = 'name' | string

export type DlcFilter = 'all' | 'dlc' | 'base'
export type QuestFilter = 'all' | 'quest' | 'other'
export type CharacterFilter = 'all' | 'Kliff' | 'Damiane' | 'Oongka' | 'unrestricted'

export interface ItemQuery {
  search: string
  category: string
  subcategory: string
  rarity: string
  character: CharacterFilter
  dlc: DlcFilter
  quest: QuestFilter
  metricKey: string
  valueSource: MetricValueSource
  sortKey: SortKey
  sortDirection: SortDirection
  bestInSlot: boolean
  groupBySlot: boolean
}

export type ListRow =
  | { kind: 'group'; id: string; label: string; count: number }
  | { kind: 'item'; id: string; item: ListItem; rank: number | null }
