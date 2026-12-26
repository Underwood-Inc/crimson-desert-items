export type FacetDimension =
  | 'category'
  | 'subcategory'
  | 'rarity'
  | 'usableOn'
  | 'character'
  | 'dlc'
  | 'quest'
  | 'acquisitionStatus'
  | 'metric'

export interface FacetCounts {
  category: ReadonlyMap<string, number>
  subcategory: ReadonlyMap<string, number>
  rarity: ReadonlyMap<string, number>
  usableOn: ReadonlyMap<string, number>
  metric: ReadonlyMap<string, number>
  character: ReadonlyMap<string, number>
  dlc: ReadonlyMap<'dlc' | 'base', number>
  quest: ReadonlyMap<'quest' | 'other', number>
  acquisitionStatus: ReadonlyMap<string, number>
}

export interface CatalogFacetSnapshot {
  counts: FacetCounts
  totalMatching: number
}