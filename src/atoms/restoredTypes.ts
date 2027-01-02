export interface RestoredDescription {
  collection: string
  slug: string
  text: string
}

export interface RestoredTableRow {
  rowClass: string | null
  cells: Array<string | number>
}

export interface RestoredTable {
  headers: string[]
  rows: RestoredTableRow[]
}

export interface RestoredSection {
  collection: string
  title: string
  lines: string[]
  lineTokens: Array<string | number>
  tables: RestoredTable[]
  links: string[]
  /** CrimsonDB “Favorite Food” header when it is not a row in the food list. */
  foodTrustHeaderFavorite?: { name: string; points: number } | null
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
  names?: string[]
}
