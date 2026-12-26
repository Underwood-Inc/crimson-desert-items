import type { MetricValue } from './metricValue.ts'
import type {
  RestoredAlternative,
  RestoredDescription,
  RestoredMapPoint,
  RestoredSection,
  RestoredWalkthrough,
} from './restoredTypes.ts'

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

/** Equipment types this Abyss Gear can socket into; null = unknown / unstated. */
export type AbyssUsableOn = string[] | null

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
  /** Populated for abyss_gear only; null means restriction unknown. */
  usableOn: AbyssUsableOn
  refinement: RefinementLevel[]
  acquisition: Acquisition[]
  /** Integer copper from baked catalog. */
  buyPrice: number | null
  /** Integer copper from baked catalog. */
  sellPrice: number | null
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
