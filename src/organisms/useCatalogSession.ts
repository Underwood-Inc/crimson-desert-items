import { useEffect, useMemo, useState } from 'react'
import type { DrillPath } from '../atoms/catalogList.ts'
import type { ItemQuery, SortKey } from '../atoms/catalogQuery.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import {
  defaultBestInSlotMetricKey,
  mergeCategoryMetricPatch,
} from '../molecules/catalog/categoryMetricQuery.ts'
import {
  applyBestInSlotToggle,
  applyMetricChange,
  catalogQueriesEqual,
} from '../molecules/catalog/catalogFilterState.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
import { buildAtFacets, facetMatchesExactly } from '../molecules/search/atSuggestions.ts'
import { dropIncompleteAtToken } from '../molecules/search/parseSearchQuery.ts'
import { buildCatalogFacetContext } from '../recipes/buildCatalogFacets.ts'
import { listCatalog } from '../recipes/listCatalog.ts'
import { loadCatalog, type CatalogBootstrap } from '../recipes/loadCatalog.ts'
import type { InstallPrompt } from '../sockets/InstallPrompt.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export function useCatalogSession(
  openCatalog: () => Promise<ItemCatalog>,
  installPrompt: InstallPrompt,
) {
  const [bootstrap, setBootstrap] = useState<CatalogBootstrap | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState<ItemQuery>(DEFAULT_QUERY)
  const [drill, setDrill] = useState<DrillPath>(EMPTY_DRILL)
  const [installAvailable, setInstallAvailable] = useState(false)
  const [craftingOpen, setCraftingOpen] = useState(false)

  useEffect(() => {
    const sync = () => setInstallAvailable(installPrompt.canPrompt())
    sync()
    return installPrompt.subscribe(sync)
  }, [])

  useEffect(() => {
    let cancelled = false
    openCatalog()
      .then((opened) => {
        if (cancelled) return
        setBootstrap(loadCatalog(opened))
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setError(cause instanceof Error ? cause.message : CATALOG_COPY.openFailed)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const metricsByKey = useMemo(() => {
    return new Map((bootstrap?.metrics ?? []).map((metric) => [metric.key, metric]))
  }, [bootstrap])

  const searchText = useMemo(() => {
    if (!bootstrap) return ''
    const atFacets = buildAtFacets({
      categories: bootstrap.categories,
      subcategories: bootstrap.allSubcategories,
      metrics: bootstrap.metrics,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
    })
    return dropIncompleteAtToken(query.search, (token) => facetMatchesExactly(atFacets, token))
  }, [bootstrap, query.search])

  const facetBundle = useMemo(() => {
    if (!bootstrap) return null
    return buildCatalogFacetContext({
      catalog: bootstrap.catalog,
      query,
      searchText,
      categories: bootstrap.categories,
      subcategories: bootstrap.catalog.listSubcategories(query.category),
      allSubcategories: bootstrap.allSubcategories,
      metrics: bootstrap.metrics,
      characters: bootstrap.characters,
      categoryImages: bootstrap.categoryImages,
      categoryImageUrl: () => null,
    })
  }, [bootstrap, query, searchText])

  useEffect(() => {
    if (!facetBundle) return
    if (!catalogQueriesEqual(facetBundle.query, query)) {
      setQuery(facetBundle.query)
    }
  }, [facetBundle, query])

  const resolvedQuery = facetBundle?.query ?? query
  const facetContext = facetBundle?.context ?? null

  const listing = useMemo(() => {
    if (!bootstrap) return null
    return listCatalog({
      catalog: bootstrap.catalog,
      query: resolvedQuery,
      drill,
      metrics: bootstrap.metrics,
      meta: bootstrap.meta,
      categories: bootstrap.categories,
      allSubcategories: bootstrap.allSubcategories,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
      categoryMetricCounts: bootstrap.categoryMetricCounts,
      adjustmentNotes: facetContext?.adjustmentNotes,
    })
  }, [bootstrap, resolvedQuery, drill, facetContext?.adjustmentNotes])

  const updateQuery = (patch: Partial<ItemQuery>) => {
    setQuery((current) => {
      if (!bootstrap) return { ...current, ...patch }

      const metrics = bootstrap.metrics
      const counts = bootstrap.categoryMetricCounts
      const categoryPatch = mergeCategoryMetricPatch(current, patch, metrics, counts)
      let next: ItemQuery = { ...current, ...categoryPatch, ...patch }

      if (patch.metricKey !== undefined) {
        next = { ...next, ...applyMetricChange(patch.metricKey, next) }
      }
      if (patch.bestInSlot !== undefined) {
        const atFacets = buildAtFacets({
          categories: bootstrap.categories,
          subcategories: bootstrap.allSubcategories,
          metrics,
          rarities: bootstrap.rarities,
          tiers: bootstrap.tiers,
          characters: bootstrap.characters,
        })
        const normalizedSearch = dropIncompleteAtToken(next.search, (token) =>
          facetMatchesExactly(atFacets, token),
        )
        const filtered = bootstrap.catalog.queryList(
          { ...next, bestInSlot: false },
          { searchText: normalizedSearch },
        )
        const togglePatch = applyBestInSlotToggle(next, patch.bestInSlot, filtered, metrics)
        next = { ...next, ...togglePatch }
        if (patch.bestInSlot && !next.metricKey) {
          const metricKey = defaultBestInSlotMetricKey(metrics, counts, next.category)
          if (metrics.some((metric) => metric.key === metricKey)) {
            next = { ...next, metricKey, sortKey: metricKey, sortDirection: 'desc', bestInSlot: true }
          }
        }
      }
      return next
    })
    if (
      patch.search !== undefined ||
      patch.category !== undefined ||
      patch.subcategory !== undefined ||
      patch.rarity !== undefined ||
      patch.character !== undefined ||
      patch.dlc !== undefined ||
      patch.quest !== undefined ||
      patch.acquisitionStatus !== undefined
    ) {
      setDrill(EMPTY_DRILL)
    }
  }

  const sortBy = (sortKey: SortKey) => {
    setQuery((current) => {
      const same = current.sortKey === sortKey
      const metric = metricsByKey.has(sortKey)
      return {
        ...current,
        sortKey,
        sortDirection: same ? (current.sortDirection === 'asc' ? 'desc' : 'asc') : 'asc',
        metricKey: metric ? sortKey : current.metricKey,
        bestInSlot: false,
      }
    })
  }

  const clearFilters = () => {
    setQuery(DEFAULT_QUERY)
    setDrill(EMPTY_DRILL)
  }

  return {
    bootstrap,
    error,
    query: resolvedQuery,
    drill,
    setDrill,
    installAvailable,
    craftingOpen,
    setCraftingOpen,
    metricsByKey,
    listing,
    facetContext,
    updateQuery,
    sortBy,
    clearFilters,
  }
}