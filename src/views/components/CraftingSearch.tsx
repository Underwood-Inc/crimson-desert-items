import { useEffect, useMemo, useState } from 'react'
import { cls } from '../cls.ts'
import styles from './CraftingSearch.module.scss'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { buildAtFacets, suggestAtFacets } from '../../molecules/search/atSuggestions.ts'
import {
  readActiveAtToken,
  replaceActiveAtToken,
} from '../../molecules/search/parseSearchQuery.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { RecentSearchStore } from '../../sockets/RecentSearchStore.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { SearchField } from './SearchField.tsx'
import { SideSheet } from './SideSheet.tsx'

const MOBILE_LAYOUT_QUERY = '(max-width: 767px)'

export interface CraftingSearchProps {
  search: string
  matchCount: number
  categories: string[]
  subcategories: string[]
  metrics: MetricDefinition[]
  rarities: string[]
  tiers: string[]
  characters: string[]
  recentSearchStore: RecentSearchStore
  onSearchChange: (search: string) => void
  onSearchChangeImmediate: (search: string) => void
}

export function CraftingSearch({
  search,
  matchCount,
  categories,
  subcategories,
  metrics,
  rarities,
  tiers,
  characters,
  recentSearchStore,
  onSearchChange,
  onSearchChangeImmediate,
}: CraftingSearchProps) {
  const mobileLayout = useMediaQuery(MOBILE_LAYOUT_QUERY)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [recentSearches, setRecentSearches] = useState<string[]>([])

  const facets = useMemo(
    () =>
      buildAtFacets({
        categories,
        subcategories,
        metrics,
        rarities,
        tiers,
        characters,
      }),
    [categories, subcategories, metrics, rarities, tiers, characters],
  )
  const activeAt = readActiveAtToken(search)
  const searchSuggestions = activeAt ? suggestAtFacets(facets, activeAt.text) : []
  const trimmed = search.trim()
  const matchHint =
    trimmed.length > 0 ? CATALOG_COPY.craftingSearchMatches(matchCount, trimmed) : null

  useEffect(() => {
    setRecentSearches(recentSearchStore.read())
  }, [recentSearchStore])

  const commitSearch = (value: string) => {
    setRecentSearches(recentSearchStore.remember(value))
  }

  const searchField = (
    <div className={cls(styles, 'craft-search-field-wrap compact-field search-field')}>
      <label className={cls(styles, 'craft-search-label')} htmlFor="crafting-search">
        {CATALOG_COPY.searchLabel}
      </label>
      <details className={cls(styles, 'search-syntax-disclosure')}>
        <summary>Search syntax</summary>
        <p className={cls(styles, 'search-syntax')}>
          {CATALOG_COPY.searchSyntax} {CATALOG_COPY.searchHint}
        </p>
      </details>
      <SearchField
        value={search}
        onChange={onSearchChange}
        placeholder={CATALOG_COPY.craftingSearchPlaceholder}
        inputId="crafting-search"
        recentSearches={recentSearches}
        suggestions={searchSuggestions}
        recentLabel={CATALOG_COPY.recentSearches}
        clearRecentLabel={CATALOG_COPY.clearRecentSearches}
        removeRecentLabel={CATALOG_COPY.removeRecentSearch}
        suggestionLabel={CATALOG_COPY.searchFilters}
        showRecent={!trimmed}
        showSuggestions={Boolean(activeAt)}
        onPickRecent={onSearchChangeImmediate}
        onRemoveRecent={(value) => setRecentSearches(recentSearchStore.remove(value))}
        onClearRecent={() => setRecentSearches(recentSearchStore.clear())}
        onPickSuggestion={(suggestion) =>
          onSearchChangeImmediate(replaceActiveAtToken(search, suggestion.insertText))
        }
        onCommit={commitSearch}
      />
      {matchHint ? <p className={cls(styles, 'craft-search-match-hint')}>{matchHint}</p> : null}
    </div>
  )

  if (!mobileLayout) {
    return <div className={cls(styles, 'craft-search-bar')}>{searchField}</div>
  }

  const activeSnippet =
    trimmed.length > 0
      ? `${trimmed.slice(0, 42)}${trimmed.length > 42 ? '…' : ''}`
      : null

  return (
  <>
      <div className={cls(styles, 'craft-search-mobile-bar')}>
        <button type="button" className={cls(styles, 'craft-search-mobile-open')} onClick={() => setSheetOpen(true)}>
          {CATALOG_COPY.craftingSearchPanel}
        </button>
        {activeSnippet ? <span className={cls(styles, 'craft-search-mobile-snippet')}>{activeSnippet}</span> : null}
        {trimmed.length > 0 ? (
          <button
            type="button"
            className={cls(styles, 'craft-search-mobile-clear')}
            aria-label="Clear search"
            onClick={() => onSearchChangeImmediate('')}
          >
            ×
          </button>
        ) : null}
      </div>
      <SideSheet
        open={sheetOpen}
        title={CATALOG_COPY.craftingSearchPanel}
        closeLabel={CATALOG_COPY.closeSidePanel}
        onClose={() => setSheetOpen(false)}
      >
        {searchField}
      </SideSheet>
    </>
  )
}