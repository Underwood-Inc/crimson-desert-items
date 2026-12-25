export type AtFacetKind =
  | 'category'
  | 'metric'
  | 'subcategory'
  | 'rarity'
  | 'tier'
  | 'character'

export interface AtFacet {
  kind: AtFacetKind
  value: string
  label: string
  aliases: string[]
}

export interface AtSuggestion {
  id: string
  label: string
  detail: string
  insertText: string
}

export {
  buildAtFacets,
  facetMatchesExactly,
  suggestAtFacets,
} from './searchAtTaxonomy.ts'