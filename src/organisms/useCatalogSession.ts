import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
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
import {
  buildCatalogLocationHash,
  buildItemLocationHash,
  parseCatalogRestoreFromLocation,
  parseItemIdFromLocation,
  snapshotFromHistoryState,
  type CatalogRestoreSnapshot,
} from '../molecules/catalog/catalogUrlState.ts'
import {
  effectiveNavigationDrill,
  normalizeDrillPath,
  queryPatchFromDrill,
  slotKeyToSubcategoryFilter,
} from '../molecules/catalog/catalogNavigationState.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
import { buildAtFacets, facetMatchesExactly } from '../molecules/search/atSuggestions.ts'
import { dropIncompleteAtToken } from '../molecules/search/parseSearchQuery.ts'
import {
  computeCatalogSlice,
  computeCatalogSliceSync,
  catalogSliceWorkerEnabled,
} from '../plugs/sqlite/catalogSliceWorkerClient.ts'
import { loadCatalog, type CatalogBootstrap } from '../recipes/loadCatalog.ts'
import type { CatalogListing } from '../recipes/listCatalog.ts'
import type { buildCatalogFacetContext } from '../recipes/buildCatalogFacets.ts'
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
  const [detailItemId, setDetailItemId] = useState<string | null>(() =>
    parseItemIdFromLocation(window.location.hash, window.location.search),
  )
  const [searchSyncToken, setSearchSyncToken] = useState(0)
  const priorSearch = useRef(query.search)
  const pendingScrollRestore = useRef<number | null>(null)
  const navigatedToItem = useRef(false)

  const applySearch = useCallback((search: string) => {
    startTransition(() => {
      setQuery((current) => (current.search === search ? current : { ...current, search }))
    })
  }, [])

  const applyDrill = useCallback((next: DrillPath) => {
    const normalized = normalizeDrillPath(next)
    setDrill(normalized)
    const patch = queryPatchFromDrill(normalized)
    startTransition(() => {
      setQuery((current) => ({ ...current, ...patch }))
    })
  }, [])

  const applyRestoreSnapshot = useCallback((snapshot: CatalogRestoreSnapshot) => {
    startTransition(() => {
      setQuery(snapshot.query)
    })
    setDrill(normalizeDrillPath(snapshot.drill))
    pendingScrollRestore.current = snapshot.scrollY
    setSearchSyncToken((token) => token + 1)
  }, [])

  useEffect(() => {
    const initialItem = parseItemIdFromLocation(window.location.hash, window.location.search)
    const catalogFromHash = parseCatalogRestoreFromLocation(window.location.hash)
    if (catalogFromHash) applyRestoreSnapshot(catalogFromHash)
    if (initialItem) setDetailItemId(initialItem)
  }, [applyRestoreSnapshot])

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
  }, [applyRestoreSnapshot])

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
    if (priorSearch.current === query.search) return
    priorSearch.current = query.search
    setDrill(EMPTY_DRILL)
  }, [query.search])

  const deferredSearch = useDeferredValue(query.search)

  const facetSearchText = useMemo(() => {
    if (!bootstrap) return ''
    const atFacets = buildAtFacets({
      categories: bootstrap.categories,
      subcategories: bootstrap.allSubcategories,
      metrics: bootstrap.metrics,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
    })
    return dropIncompleteAtToken(deferredSearch, (token) =>
      facetMatchesExactly(atFacets, token),
    )
  }, [bootstrap, deferredSearch])

  /** Item table SQL tracks committed search immediately (worker-backed); facets stay deferred. */
  const listingQuery = query

  const facetQuery = useMemo(
    () => ({ ...query, search: deferredSearch }),
    [query, deferredSearch],
  )

  const deferredFacetQuery = useDeferredValue(facetQuery)
  const deferredFacetSearchText = useDeferredValue(facetSearchText)

  const [catalogSlice, setCatalogSlice] = useState<{
    listing: CatalogListing | null
    facetBundle: ReturnType<typeof buildCatalogFacetContext> | null
    sliceFacetQuery: ItemQuery | null
  }>({ listing: null, facetBundle: null, sliceFacetQuery: null })
  const catalogSliceRequest = useRef(0)
  const hadListingRef = useRef(false)

  useEffect(() => {
    if (!bootstrap) {
      hadListingRef.current = false
      setCatalogSlice({ listing: null, facetBundle: null, sliceFacetQuery: null })
      return
    }
    const requestId = (catalogSliceRequest.current += 1)
    const input = {
      bootstrap,
      facetQuery: listingQuery,
      drill,
      deferredFacetQuery,
      deferredFacetSearchText,
    }
    const apply = (result: Awaited<ReturnType<typeof computeCatalogSlice>>) => {
      if (requestId !== catalogSliceRequest.current) return
      setCatalogSlice({
        listing: result.listing,
        facetBundle: result.facetBundle,
        sliceFacetQuery: input.deferredFacetQuery,
      })
    }
    if (catalogSliceWorkerEnabled()) {
      if (!hadListingRef.current) {
        apply(computeCatalogSliceSync(input))
        hadListingRef.current = true
      }
      void computeCatalogSlice(input)
        .then((result) => {
          startTransition(() => apply(result))
        })
        .catch(() => {
          if (requestId !== catalogSliceRequest.current) return
          startTransition(() => apply(computeCatalogSliceSync(input)))
        })
      return
    }
    apply(computeCatalogSliceSync(input))
  }, [bootstrap, drill, listingQuery, deferredFacetQuery, deferredFacetSearchText])

  const listing = catalogSlice.listing
  const facetBundle = catalogSlice.facetBundle

  useEffect(() => {
    if (!facetBundle || !catalogSlice.sliceFacetQuery) return
    if (!catalogQueriesEqual(deferredFacetQuery, facetQuery)) return
    if (!catalogQueriesEqual(deferredFacetQuery, catalogSlice.sliceFacetQuery)) return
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
  }, [facetBundle, catalogSlice.sliceFacetQuery, deferredFacetQuery, facetQuery])

  const sliceMatchesDeferred =
    catalogSlice.sliceFacetQuery != null &&
    catalogQueriesEqual(deferredFacetQuery, catalogSlice.sliceFacetQuery)
  const facetInputSynced =
    catalogQueriesEqual(deferredFacetQuery, facetQuery) && sliceMatchesDeferred
  const resolvedQuery = facetInputSynced ? (facetBundle?.query ?? facetQuery) : facetQuery
  const facetContext = facetInputSynced ? (facetBundle?.context ?? null) : null

  const displayQuery = useMemo(() => {
    const navigation = effectiveNavigationDrill(resolvedQuery, drill)
    if (!navigation.category) return resolvedQuery
    return {
      ...resolvedQuery,
      category: navigation.category,
      subcategory:
        navigation.slot === null ? 'all' : slotKeyToSubcategoryFilter(navigation.slot),
    }
  }, [resolvedQuery, drill])

  const listingForView = useMemo(() => {
    if (!listing) return null
    const notes = facetContext?.adjustmentNotes ?? []
    if (notes.length === 0) return listing
    return {
      ...listing,
      summaryLines: [...notes, ...listing.summaryLines],
    }
  }, [listing, facetContext?.adjustmentNotes])

  useEffect(() => {
    if (pendingScrollRestore.current == null) return
    const target = pendingScrollRestore.current
    pendingScrollRestore.current = null
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: target, behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [detailItemId, listing])

  const updateQuery = (patch: Partial<ItemQuery>) => {
    if (patch.search !== undefined) {
      applySearch(patch.search)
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
    startTransition(() => {
      setQuery(DEFAULT_QUERY)
    })
    setDrill(EMPTY_DRILL)
    setSearchSyncToken((token) => token + 1)
  }

  const catalogRestoreSnapshot = (): CatalogRestoreSnapshot => ({
    query: displayQuery,
    drill,
    scrollY: window.scrollY,
    searchDraft: displayQuery.search,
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
      history.replaceState(
        { catalogRestore: catalogRestoreSnapshot() },
        '',
        hash || window.location.pathname + window.location.search,
      )
    }
  }

  return {
    bootstrap,
    error,
    query: displayQuery,
    applySearch,
    searchSyncToken,
    drill,
    setDrill: applyDrill,
    installAvailable,
    craftingOpen,
    setCraftingOpen,
    metricsByKey,
    listing: listingForView,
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