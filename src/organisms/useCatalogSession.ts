import { useEffect, useMemo, useRef, useState } from 'react'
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
import {
  buildCatalogLocationHash,
  buildItemLocationHash,
  parseCatalogRestoreFromLocation,
  parseItemIdFromLocation,
  snapshotFromHistoryState,
  type CatalogRestoreSnapshot,
} from '../molecules/catalog/catalogUrlState.ts'
import {
  DEFAULT_SEARCH_DEBOUNCE_MS,
  useDebouncedState,
} from '../views/hooks/useDebouncedState.ts'

export function useCatalogSession(
  openCatalog: () => Promise<ItemCatalog>,
  installPrompt: InstallPrompt,
) {
  const [bootstrap, setBootstrap] = useState<CatalogBootstrap | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState<ItemQuery>(DEFAULT_QUERY)
  const [searchDraft, committedSearch, setSearchDraft] = useDebouncedState(
    '',
    DEFAULT_SEARCH_DEBOUNCE_MS,
  )
  const priorCommittedSearch = useRef(committedSearch)
  const [drill, setDrill] = useState<DrillPath>(EMPTY_DRILL)
  const [installAvailable, setInstallAvailable] = useState(false)
  const [craftingOpen, setCraftingOpen] = useState(false)
  const [detailItemId, setDetailItemId] = useState<string | null>(() =>
    parseItemIdFromLocation(window.location.hash, window.location.search),
  )
  const pendingScrollRestore = useRef<number | null>(null)
  const navigatedToItem = useRef(false)

  const applyRestoreSnapshot = (snapshot: CatalogRestoreSnapshot) => {
    setSearchDraft(snapshot.searchDraft, { immediate: true })
    setQuery(snapshot.query)
    setDrill(snapshot.drill)
    pendingScrollRestore.current = snapshot.scrollY
  }

  useEffect(() => {
    const initialItem = parseItemIdFromLocation(window.location.hash, window.location.search)
    const catalogFromHash = parseCatalogRestoreFromLocation(window.location.hash)
    if (catalogFromHash) applyRestoreSnapshot(catalogFromHash)
    if (initialItem) setDetailItemId(initialItem)
  }, [])

  useEffect(() => {
    const onNavigate = () => {
      const itemId = parseItemIdFromLocation(window.location.hash, window.location.search)
      setDetailItemId(itemId)
      if (itemId) return
      const fromState = snapshotFromHistoryState(history.state)
      const fromHash = parseCatalogRestoreFromLocation(window.location.hash)
      const restore = fromState ?? fromHash
      if (restore) applyRestoreSnapshot(restore)
    }
    window.addEventListener('popstate', onNavigate)
    window.addEventListener('hashchange', onNavigate)
    return () => {
      window.removeEventListener('popstate', onNavigate)
      window.removeEventListener('hashchange', onNavigate)
    }
  }, [])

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

  useEffect(() => {
    setQuery((current) =>
      current.search === committedSearch ? current : { ...current, search: committedSearch },
    )
  }, [committedSearch])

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
    return dropIncompleteAtToken(query.search, (token) =>
      facetMatchesExactly(atFacets, token),
    )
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
    const reconciled = facetBundle.query
    setQuery((current) => {
      const currentView = { ...current, search: reconciled.search }
      if (catalogQueriesEqual(reconciled, currentView)) {
        return current
      }
      const { search: _ignored, ...filterPatch } = reconciled
      const next = { ...current, ...filterPatch }
      return (Object.keys(next) as Array<keyof ItemQuery>).every((key) => next[key] === current[key])
        ? current
        : next
    })
  }, [facetBundle])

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

  useEffect(() => {
    if (pendingScrollRestore.current == null) return
    const target = pendingScrollRestore.current
    pendingScrollRestore.current = null
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: target, behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [detailItemId, listing])

  useEffect(() => {
    if (priorCommittedSearch.current === committedSearch) return
    priorCommittedSearch.current = committedSearch
    setDrill(EMPTY_DRILL)
  }, [committedSearch])

  const updateQuery = (patch: Partial<ItemQuery>) => {
    if (patch.search !== undefined) {
      setSearchDraft(patch.search, { immediate: true })
    }
    const { search: _searchPatch, ...filterPatch } = patch
    if (Object.keys(filterPatch).length === 0) {
      return
    }
    setQuery((current) => {
      if (!bootstrap) return { ...current, ...filterPatch }

      const metrics = bootstrap.metrics
      const counts = bootstrap.categoryMetricCounts
      const categoryPatch = mergeCategoryMetricPatch(current, filterPatch, metrics, counts)
      let next: ItemQuery = { ...current, ...categoryPatch, ...filterPatch }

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
        const normalizedSearch = dropIncompleteAtToken(committedSearch, (token) =>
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
      filterPatch.category !== undefined ||
      filterPatch.subcategory !== undefined ||
      filterPatch.rarity !== undefined ||
      filterPatch.character !== undefined ||
      filterPatch.dlc !== undefined ||
      filterPatch.quest !== undefined ||
      filterPatch.acquisitionStatus !== undefined
    ) {
      setDrill(EMPTY_DRILL)
    }
  }

  const setCatalogSearch = (search: string) => {
    setSearchDraft(search, search === '' ? { immediate: true } : undefined)
  }

  const setCatalogSearchImmediate = (search: string) => {
    setSearchDraft(search, { immediate: true })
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
    setSearchDraft('', { immediate: true })
    setQuery(DEFAULT_QUERY)
    setDrill(EMPTY_DRILL)
  }

  const catalogRestoreSnapshot = (): CatalogRestoreSnapshot => ({
    query: resolvedQuery,
    drill,
    scrollY: window.scrollY,
    searchDraft: committedSearch,
  })

  const openDetailItem = (itemId: string) => {
    if (!itemId.trim()) return
    const snapshot = catalogRestoreSnapshot()
    navigatedToItem.current = true
    history.pushState({ catalogRestore: snapshot }, '', buildItemLocationHash(itemId))
    setDetailItemId(itemId)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const closeDetailItem = () => {
    if (navigatedToItem.current) {
      history.back()
      return
    }
    const snapshot = snapshotFromHistoryState(history.state) ?? catalogRestoreSnapshot()
    history.replaceState(null, '', buildCatalogLocationHash(snapshot))
    setDetailItemId(null)
    applyRestoreSnapshot(snapshot)
  }

  const replaceCatalogLocation = () => {
    if (detailItemId) return
    const hash = buildCatalogLocationHash(catalogRestoreSnapshot())
    if (hash !== window.location.hash) {
      history.replaceState({ catalogRestore: catalogRestoreSnapshot() }, '', hash || window.location.pathname + window.location.search)
    }
  }

  return {
    bootstrap,
    error,
    query: resolvedQuery,
    searchDraft,
    setCatalogSearch,
    setCatalogSearchImmediate,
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
    detailItemId,
    openDetailItem,
    closeDetailItem,
    replaceCatalogLocation,
  }
}