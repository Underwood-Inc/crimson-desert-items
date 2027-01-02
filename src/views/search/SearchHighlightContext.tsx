import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { AtFacet } from '../../molecules/search/atSuggestions.ts'
import { facetMatchesExactly } from '../../molecules/search/atSuggestions.ts'
import type { NameWordFuzzyIndex } from '../../molecules/search/nameWordFuzzy.ts'
import {
  extractHighlightPatterns,
  type HighlightPattern,
  highlightPatternsActive,
} from '../../molecules/search/highlightPattern.ts'

interface SearchHighlightContextValue {
  patterns: readonly HighlightPattern[]
  active: boolean
}

const SearchHighlightContext = createContext<SearchHighlightContextValue>({
  patterns: [],
  active: false,
})

export function SearchHighlightProvider({
  search,
  facets,
  nameFuzzyIndex,
  children,
}: {
  search: string
  facets: readonly AtFacet[]
  nameFuzzyIndex?: NameWordFuzzyIndex
  children: ReactNode
}) {
  const patterns = useMemo(
    () =>
      extractHighlightPatterns(search, {
        facets,
        isCompleteAtToken: (token) => facetMatchesExactly([...facets], token),
        nameFuzzyIndex,
      }),
    [facets, nameFuzzyIndex, search],
  )
  const value = useMemo(
    () => ({
      patterns,
      active: highlightPatternsActive(patterns),
    }),
    [patterns],
  )

  return <SearchHighlightContext.Provider value={value}>{children}</SearchHighlightContext.Provider>
}

export function useSearchHighlight(): SearchHighlightContextValue {
  return useContext(SearchHighlightContext)
}