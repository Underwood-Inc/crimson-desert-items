import { useEffect, useMemo, useState } from 'react'
import type { DrillPath } from '../atoms/catalogList.ts'
import type { ItemQuery, SortKey } from '../atoms/catalogQuery.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import {
  defaultBestInSlotMetricKey,
  mergeCategoryMetricPatch,
} from '../molecules/catalog/categoryMetricQuery.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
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

  const listing = useMemo(() => {
    if (!bootstrap) return null
    return listCatalog({
      catalog: bootstrap.catalog,
      query,
      drill,
      metrics: bootstrap.metrics,
      meta: bootstrap.meta,
      categories: bootstrap.categories,
      allSubcategories: bootstrap.allSubcategories,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
      categoryMetricCounts: bootstrap.categoryMetricCounts,
    })
  }, [bootstrap, query, drill])

  const updateQuery = (patch: Partial<ItemQuery>) => {
    setQuery((current) => {
      const metrics = bootstrap?.metrics ?? []
      const counts = bootstrap?.categoryMetricCounts ?? {}
      const categoryPatch = mergeCategoryMetricPatch(current, patch, metrics, counts)
      const merged = { ...current, ...categoryPatch }
      if (patch.bestInSlot === true && !merged.metricKey) {
        const metricKey = defaultBestInSlotMetricKey(metrics, counts, merged.category)
        if (metrics.some((metric) => metric.key === metricKey)) {
          merged.metricKey = metricKey
          merged.sortKey = metricKey
          merged.sortDirection = 'desc'
        }
      }
      return merged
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
    query,
    drill,
    setDrill,
    installAvailable,
    craftingOpen,
    setCraftingOpen,
    metricsByKey,
    listing,
    updateQuery,
    sortBy,
    clearFilters,
  }
}
