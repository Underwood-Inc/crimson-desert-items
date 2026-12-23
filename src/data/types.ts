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

export interface PetMountAcquisition {
  status: string
  locationText: string | null
  acquisitionText: string | null
  tamingMethod: string | null
}

export interface ItemFlags {
  isDlc: boolean
  isQuestReward: boolean
  cannotSell: boolean
  destroyedOnBreak: boolean
  hasDlcChip: boolean
  isNewInDlc: boolean
}

export interface RestoredDescription {
  collection: string
  slug: string
  text: string
}

export interface RestoredTableRow {
  rowClass: string | null
  cells: string[]
}

export interface RestoredTable {
  headers: string[]
  rows: RestoredTableRow[]
}

export interface RestoredSection {
  collection: string
  title: string
  lines: string[]
  lineTokens: string[]
  tables: RestoredTable[]
  links: string[]
}

export interface RestoredWalkthrough {
  sectionType: string
  text: string
}

export interface RestoredMapPoint {
  x: number
  y: number
}

export interface RestoredAlternative {
  label: string
  text: string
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
  description: string
  descriptions: RestoredDescription[]
  icon: string | null
  metrics: Record<string, MetricValue>
  effects: ItemEffect[]
  abyssGear: AbyssGearInfo | null
  refinement: RefinementLevel[]
  acquisition: Acquisition[]
  buyPrice: string | null
  sellPrice: string | null
  sourceLabel: string | null
  variantOf: string | null
  sections: RestoredSection[]
  walkthroughs: RestoredWalkthrough[]
  mapPoints: RestoredMapPoint[]
  vendorLines: string[]
  questLines: string[]
  craftingAlternatives: RestoredAlternative[]
  refinementAlternatives: RestoredAlternative[]
  petMountAcquisition: PetMountAcquisition | null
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
  metrics: Record<string, MetricValue>
  categoryLabel: string
  slotLabel: string
  itemTypeLabel: string
  petMountAcquisition: PetMountAcquisition | null
}

export type MetricValueSource = 'base' | 'max'
export type SortDirection = 'asc' | 'desc'
export type ColumnSortKey =
  | 'name'
  | 'category'
  | 'slot'
  | 'itemType'
  | 'rarity'
  | 'usableBy'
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

export interface ItemQuery {
  search: string
  category: string
  subcategory: string
  rarity: string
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
