export interface RefinementChip {
  quantity: string
  name: string
  icon: string | null
}

export interface RefinementStatView {
  label: string
  value: string
  delta: string | null
  stored: string[]
}

export interface RefinementAlternativeView {
  label: string
  chips: RefinementChip[]
  stored: string[]
}

export interface RefinementNote {
  label: string
  text: string
}

export interface RefinementLevelView {
  level: number
  label: string
  reachedFrom: string | null
  stats: RefinementStatView[]
  statText: string[]
  materials: RefinementChip[]
  materialText: string[]
  materialSets: Array<{ chips: RefinementChip[]; stored: string[] }>
  alternatives: RefinementAlternativeView[]
  priceLabel: string
  price: string | null
  priceSilver: number | null
  extra: string[]
  storedLevels: string[]
  notes: RefinementNote[]
}

export interface RefinementCurve {
  label: string
  range: string
  values: Array<number | null>
  price: boolean
}

export interface RefinementViewModel {
  kind: 'none' | 'single' | 'gauge'
  singleLabel: string
  singleText: string[]
  minLevel: number
  maxLevel: number
  levels: RefinementLevelView[]
  curves: RefinementCurve[]
  altLevels: number[]
  artifactLevel: number | null
  leftover: string[]
  leftoverNotes: RefinementNote[]
}

export interface LevelDraft {
  level: number
  labels: string[]
  stats: Map<string, { value: string; numeric: number | null; stored: string[] }>
  statText: string[]
  materials: RefinementChip[]
  materialKeys: Set<string>
  materialText: string[]
  rawMaterials: string[]
  materialSets: Array<{ signature: string; chips: RefinementChip[]; stored: string[] }>
  alternatives: RefinementAlternativeView[]
  priceLabel: string
  prices: string[]
  extra: string[]
}
