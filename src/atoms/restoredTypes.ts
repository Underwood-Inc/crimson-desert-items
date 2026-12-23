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
  names?: string[]
}
