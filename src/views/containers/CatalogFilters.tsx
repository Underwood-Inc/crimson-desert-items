import { useCallback, useEffect, useMemo, useState } from 'react'
import { cls } from '../cls.ts'
import styles from './CatalogFilters.module.scss'
import { FilterPanel } from '../components/FilterPanel.tsx'
import { SideSheet } from '../components/SideSheet.tsx'
import {
  CATALOG_COPY,
  filterSelects,
  metricMenuOptions,
  sortSelectOptions,
} from '../../molecules/catalog/catalogCopy.ts'
import {
  categoryHasSortableMetrics,
  metricsAvailableForCategory,
} from '../../molecules/catalog/categoryMetricQuery.ts'
import type { CategoryMetricCounts } from '../../molecules/catalog/categoryMetricQuery.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import type { AcquisitionStatusFilter, CharacterFilter, ColumnSortKey, DlcFilter, ItemQuery, QuestFilter } from '../../atoms/catalogQuery.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { COLUMN_SORT_KEYS } from '../../atoms/catalogQuery.ts'
import { buildAtFacets, suggestAtFacets } from '../../molecules/search/atSuggestions.ts'
import {
  readActiveAtToken,
  replaceActiveAtToken,
} from '../../molecules/search/parseSearchQuery.ts'
import type { RecentSearchStore } from '../../sockets/RecentSearchStore.ts'
import type { CatalogFacetContext } from '../../recipes/buildCatalogFacets.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'

const MOBILE_LAYOUT_QUERY = '(max-width: 767px)'

interface CatalogFiltersProps {
  query: ItemQuery
  onSearchDebounced: (search: string) => void
  onSearchImmediate: (search: string) => void
  searchSyncToken: number
  categories: string[]
  subcategories: string[]
  allSubcategories: string[]
  rarities: string[]
  tiers: string[]
  characters: string[]
  categoryImages: Record<string, string | null>
  metrics: MetricDefinition[]
  facetContext: CatalogFacetContext | null
  categoryMetricCounts: CategoryMetricCounts
  recentSearchStore: RecentSearchStore
  assetBaseUrl: string
  onChange: (patch: Partial<ItemQuery>) => void
}

export function CatalogFilters({
  query,
  onSearchDebounced,
  onSearchImmediate,
  searchSyncToken,
  categories,
  subcategories,
  allSubcategories,
  rarities,
  tiers,
  characters,
  categoryImages,
  metrics,
  facetContext,
  categoryMetricCounts,
  recentSearchStore,
  assetBaseUrl,
  onChange,
}: CatalogFiltersProps) {
  const mobileLayout = useMediaQuery(MOBILE_LAYOUT_QUERY)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const [searchDraftSnippet, setSearchDraftSnippet] = useState(query.search)
  const fallbackOptions = filterSelects({
    categories,
    subcategories,
    categoryImages,
    categoryImageUrl: (icon) => iconUrl(icon, assetBaseUrl),
  })
  const options = useMemo(() => {
    if (!facetContext) return fallbackOptions
    return {
      ...facetContext.filterOptions,
      category: facetContext.filterOptions.category.map((entry) => ({
        ...entry,
        imageUrl:
          entry.value === 'all'
            ? undefined
            : iconUrl(categoryImages[entry.value] ?? null, assetBaseUrl),
      })),
    }
  }, [facetContext, fallbackOptions, categoryImages, assetBaseUrl])
  const facets = useMemo(
    () =>
      buildAtFacets({
        categories,
        subcategories: allSubcategories,
        metrics,
        rarities,
        tiers,
        characters,
      }),
    [categories, allSubcategories, metrics, rarities, tiers, characters],
  )
  const suggestionsForDraft = useCallback(
    (draft: string) => {
      const activeAt = readActiveAtToken(draft)
      if (!activeAt) return []
      return suggestAtFacets(facets, activeAt.text)
    },
    [facets],
  )
  const categoryMetrics = metricsAvailableForCategory(metrics, categoryMetricCounts, query.category)
  const hasCategoryMetrics = categoryHasSortableMetrics(metrics, categoryMetricCounts, query.category)
  const facetMetricOptions = facetContext?.metricOptions
  const metricHasValues =
    (facetMetricOptions?.some((option) => option.value) ?? false) || hasCategoryMetrics
  const metricSelectOptions = facetMetricOptions
    ? facetMetricOptions
    : hasCategoryMetrics
      ? metricMenuOptions(categoryMetrics)
      : [{ value: '', label: CATALOG_COPY.noMetricsForCategory }]
  const usableOnOptions = options.usableOn ?? []
  const showUsableOnFilter = usableOnOptions.length > 1
  const usableOnInPrimary = showUsableOnFilter && query.category === 'abyss_gear'
  const usableOnSelect = {
    id: 'usable-on',
    label: CATALOG_COPY.usableOnEquipment,
    value: query.usableOn,
    options: usableOnOptions,
    searchable: true,
    searchPlaceholder: CATALOG_COPY.usableOnEquipment,
    onChange: (usableOn: string) => onChange({ usableOn }),
  }

  const bisUi = facetContext?.bestInSlotUi
  const bestInSlotDisabled = bisUi?.disabled ?? !metricHasValues
  const bestInSlotTitle =
    bisUi?.disabledReason ??
    (!metricHasValues ? CATALOG_COPY.bestInSlotSuspendedNoMetrics : undefined)

  useEffect(() => {
    setRecentSearches(recentSearchStore.read())
  }, [])

  useEffect(() => {
    setSearchDraftSnippet(query.search)
  }, [query.search])

  const commitSearch = (value: string) => {
    setRecentSearches(recentSearchStore.remember(value))
  }

  const filterPanel = (
    <FilterPanel
      layout={mobileLayout ? 'drawer' : 'toolbar'}
      committedSearchValue={query.search}
      onSearchDebouncedChange={onSearchDebounced}
      onSearchImmediateChange={onSearchImmediate}
      onSearchDraftChange={setSearchDraftSnippet}
      suggestionsForDraft={suggestionsForDraft}
      searchLabel={CATALOG_COPY.searchLabel}
      searchPlaceholder={CATALOG_COPY.searchPlaceholder}
      searchSyntax={CATALOG_COPY.searchSyntax}
      searchHint={CATALOG_COPY.searchHint}
      recentSearches={recentSearches}
      recentLabel={CATALOG_COPY.recentSearches}
      clearRecentLabel={CATALOG_COPY.clearRecentSearches}
      removeRecentLabel={CATALOG_COPY.removeRecentSearch}
      suggestionLabel={CATALOG_COPY.searchFilters}
      onPickRecentSearch={(search) => onSearchImmediate(search)}
      onRemoveRecentSearch={(search) => setRecentSearches(recentSearchStore.remove(search))}
      onClearRecentSearches={() => setRecentSearches(recentSearchStore.clear())}
      onPickSearchSuggestion={(suggestion) => {
        const next = replaceActiveAtToken(searchDraftSnippet, suggestion.insertText)
        onSearchImmediate(next)
      }}
      onSearchCommit={commitSearch}
      searchSyncToken={searchSyncToken}
      primarySelects={[
        {
          id: 'category',
          label: CATALOG_COPY.category,
          value: query.category,
          options: options.category,
          menuAlign: 'end',
          onChange: (category) =>
            onChange({
              category,
              subcategory: 'all',
              usableOn: category === 'abyss_gear' ? query.usableOn : 'all',
            }),
        },
        {
          id: 'rarity',
          label: CATALOG_COPY.rarity,
          value: query.rarity,
          options: options.rarity,
          onChange: (rarity) => onChange({ rarity }),
        },
        ...(usableOnInPrimary ? [usableOnSelect] : []),
        {
          id: 'metric',
          label: CATALOG_COPY.metric,
          value: metricHasValues ? query.metricKey : '',
          disabled: !metricHasValues,
          options: metricSelectOptions,
          searchable: metricHasValues,
          searchPlaceholder: CATALOG_COPY.searchMetrics,
          assetBaseUrl,
          onChange: (metricKey) => onChange({ metricKey }),
        },
      ]}
      overflowLabel={CATALOG_COPY.moreFilters}
      overflowSelects={[
        {
          id: 'subcategory',
          label: CATALOG_COPY.subcategory,
          value: query.subcategory,
          options: options.subcategory,
          searchable: true,
          searchPlaceholder: CATALOG_COPY.subcategory,
          onChange: (subcategory) => onChange({ subcategory }),
        },
        ...(showUsableOnFilter && !usableOnInPrimary ? [usableOnSelect] : []),
        {
          id: 'character',
          label: CATALOG_COPY.usableCharacter,
          value: query.character,
          options: options.character,
          onChange: (character) => onChange({ character: character as CharacterFilter }),
        },
        {
          id: 'dlc',
          label: CATALOG_COPY.dlcFilter,
          value: query.dlc,
          options: options.dlc,
          onChange: (dlc) => onChange({ dlc: dlc as DlcFilter }),
        },
        {
          id: 'quest',
          label: CATALOG_COPY.questFilter,
          value: query.quest,
          options: options.quest,
          onChange: (quest) => onChange({ quest: quest as QuestFilter }),
        },
        {
          id: 'acquisition-status',
          label: CATALOG_COPY.acquisitionStatusFilter,
          value: query.acquisitionStatus,
          options: options.acquisitionStatus,
          onChange: (acquisitionStatus) =>
            onChange({ acquisitionStatus: acquisitionStatus as AcquisitionStatusFilter }),
        },
        {
          id: 'value',
          label: CATALOG_COPY.value,
          value: query.valueSource,
          options: options.value,
          onChange: (valueSource) =>
            onChange({ valueSource: valueSource as ItemQuery['valueSource'] }),
        },
        {
          id: 'sort',
          label: CATALOG_COPY.sort,
          value:
            COLUMN_SORT_KEYS.includes(query.sortKey as ColumnSortKey) ||
            metrics.some((metric) => metric.key === query.sortKey)
              ? query.sortKey
              : 'name',
          options:
            facetContext?.sortOptions ??
            sortSelectOptions(metricHasValues ? categoryMetrics : metrics),
          searchable: true,
          searchPlaceholder: CATALOG_COPY.searchMetrics,
          onChange: (sortKey) => {
            const metric = metrics.some((entry) => entry.key === sortKey)
            onChange({
              sortKey,
              metricKey: metric ? sortKey : query.metricKey,
            })
          },
        },
        {
          id: 'direction',
          label: CATALOG_COPY.direction,
          value: query.sortDirection,
          disabled: query.bestInSlot,
          options: options.direction,
          onChange: (sortDirection) =>
            onChange({ sortDirection: sortDirection as ItemQuery['sortDirection'] }),
        },
      ]}
      toggles={[
        {
          id: 'best-in-slot',
          label: CATALOG_COPY.bestInSlot,
          checked: query.bestInSlot,
          disabled: bestInSlotDisabled,
          title: bestInSlotTitle,
          onChange: (bestInSlot) => onChange({ bestInSlot }),
        },
        {
          id: 'group-by-slot',
          label: CATALOG_COPY.groupBySlot,
          checked: query.bestInSlot && query.groupBySlot,
          disabled: bisUi?.groupBySlotDisabled ?? !query.bestInSlot,
          title: bisUi?.groupBySlotReason ?? undefined,
          onChange: (groupBySlot) => onChange({ groupBySlot }),
        },
      ]}
    />
  )

  if (!mobileLayout) {
    return filterPanel
  }

  const searchSnippet = searchDraftSnippet.trim()
  const activeSnippet =
    searchSnippet.length > 0
      ? `${searchSnippet.slice(0, 42)}${searchSnippet.length > 42 ? '…' : ''}`
      : null

  return (
    <>
      <div className={cls(styles, 'mobile-chrome-bar')}>
        <button type="button" className={cls(styles, 'mobile-chrome-button')} onClick={() => setSheetOpen(true)}>
          {CATALOG_COPY.searchAndFilters}
        </button>
        {activeSnippet ? <span className={cls(styles, 'mobile-chrome-snippet')}>{activeSnippet}</span> : null}
      </div>
      <SideSheet
        open={sheetOpen}
        title={CATALOG_COPY.searchAndFilters}
        closeLabel={CATALOG_COPY.closeSidePanel}
        onClose={() => setSheetOpen(false)}
      >
        {filterPanel}
      </SideSheet>
    </>
  )
}