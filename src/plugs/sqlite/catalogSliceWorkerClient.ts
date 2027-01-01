import type { DrillPath } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import { buildCatalogFacetContext } from '../../recipes/buildCatalogFacets.ts'
import type { CatalogBootstrap } from '../../recipes/loadCatalog.ts'
import { listCatalog, type CatalogListing } from '../../recipes/listCatalog.ts'
import { catalogQueriesEqual } from '../../molecules/catalog/catalogFilterState.ts'
import { deserializeFacetSnapshot } from './facetSnapshotCodec.ts'

interface SliceWorkerResponse {
  type: 'slice'
  id: number
  listing: CatalogListing
  facetBundle: {
    query: ItemQuery
    context: {
      snapshot: Parameters<typeof deserializeFacetSnapshot>[0]
      filterOptions: ReturnType<typeof buildCatalogFacetContext>['context']['filterOptions']
      metricOptions: ReturnType<typeof buildCatalogFacetContext>['context']['metricOptions']
      sortOptions: ReturnType<typeof buildCatalogFacetContext>['context']['sortOptions']
      bestInSlotUi: ReturnType<typeof buildCatalogFacetContext>['context']['bestInSlotUi']
      adjustmentNotes: string[]
    }
  }
}

type WorkerOutMessage =
  | { type: 'ready' }
  | SliceWorkerResponse
  | { type: 'error'; id?: number; message: string }

export interface CatalogSliceResult {
  listing: CatalogListing
  facetBundle: ReturnType<typeof buildCatalogFacetContext>
}

let worker: Worker | null = null
let readyPromise: Promise<void> | null = null
let seededBytes: Uint8Array | null = null
let nextId = 1
const pending = new Map<number, { resolve: (value: CatalogSliceResult) => void; reject: (error: Error) => void }>()

function workerSupported(): boolean {
  return typeof Worker !== 'undefined' && typeof window !== 'undefined'
}

/** Browser catalog uses the slice worker when available (Node tests use sync SQL). */
export function catalogSliceWorkerEnabled(): boolean {
  return workerSupported()
}

export function seedCatalogSliceWorker(bytes: Uint8Array): void {
  if (!workerSupported()) return
  seededBytes = bytes.slice()
}

function attachWorkerHandlers(instance: Worker, onReady?: () => void) {
  const onMessage = (event: MessageEvent<WorkerOutMessage>) => {
    const data = event.data
    if (data.type === 'ready') {
      onReady?.()
      return
    }
    if (data.type === 'slice') {
      const handlers = pending.get(data.id)
      if (!handlers) return
      pending.delete(data.id)
      handlers.resolve({
        listing: data.listing,
        facetBundle: {
          query: data.facetBundle.query,
          context: {
            ...data.facetBundle.context,
            snapshot: deserializeFacetSnapshot(data.facetBundle.context.snapshot),
          },
        },
      })
      return
    }
    if (data.type === 'error') {
      if (data.id != null) {
        const handlers = pending.get(data.id)
        if (handlers) {
          pending.delete(data.id)
          handlers.reject(new Error(data.message))
        }
      }
    }
  }
  instance.addEventListener('message', onMessage)
  instance.addEventListener('error', () => {
    for (const [, handlers] of pending) {
      handlers.reject(new Error('Catalog slice worker failed.'))
    }
    pending.clear()
  })
}

function ensureCatalogSliceWorker(): Promise<void> | null {
  if (!workerSupported() || !seededBytes) return null
  if (readyPromise) return readyPromise
  return initCatalogSliceWorker(seededBytes)
}

export function initCatalogSliceWorker(bytes: Uint8Array): Promise<void> {
  if (!workerSupported()) {
    return Promise.resolve()
  }
  if (readyPromise) return readyPromise
  const copy = bytes.slice()
  const instance = new Worker(new URL('./catalogSlice.worker.ts', import.meta.url), { type: 'module' })
  worker = instance
  readyPromise = new Promise((resolve, reject) => {
    attachWorkerHandlers(instance, resolve)
    instance.addEventListener('error', () => {
      reject(new Error('Catalog slice worker failed to start.'))
    })
    instance.postMessage({ type: 'init', bytes: copy.buffer }, [copy.buffer])
  })
  return readyPromise
}

export function warmCatalogSliceWorker(): void {
  if (!workerSupported() || !seededBytes) return
  void ensureCatalogSliceWorker()?.catch(() => {
    /* listing falls back to sync SQL until the worker is ready */
  })
}

export async function computeCatalogSlice(input: {
  facetQuery: ItemQuery
  drill: DrillPath
  deferredFacetQuery: ItemQuery
  deferredFacetSearchText: string
  bootstrap: CatalogBootstrap
}): Promise<CatalogSliceResult> {
  const warmup = ensureCatalogSliceWorker()
  if (!warmup || !worker) {
    return computeCatalogSliceSync(input)
  }
  await warmup
  if (!worker) {
    return computeCatalogSliceSync(input)
  }
  const id = nextId++
  const promise = new Promise<CatalogSliceResult>((resolve, reject) => {
    pending.set(id, { resolve, reject })
  })
  worker.postMessage({
    type: 'slice',
    id,
    facetQuery: input.facetQuery,
    drill: input.drill,
    deferredFacetQuery: input.deferredFacetQuery,
    deferredFacetSearchText: input.deferredFacetSearchText,
  })
  return promise
}

export function computeCatalogSliceSync(input: {
  facetQuery: ItemQuery
  drill: DrillPath
  deferredFacetQuery: ItemQuery
  deferredFacetSearchText: string
  bootstrap: CatalogBootstrap
}): CatalogSliceResult {
  const { bootstrap } = input
  const listing = listCatalog({
    catalog: bootstrap.catalog,
    query: input.facetQuery,
    drill: input.drill,
    metrics: bootstrap.metrics,
    meta: bootstrap.meta,
    categories: bootstrap.categories,
    allSubcategories: bootstrap.allSubcategories,
    rarities: bootstrap.rarities,
    tiers: bootstrap.tiers,
    characters: bootstrap.characters,
    categoryMetricCounts: bootstrap.categoryMetricCounts,
    adjustmentNotes: undefined,
  })
  const filteredItemsOverride = catalogQueriesEqual(input.deferredFacetQuery, input.facetQuery)
    ? listing.filteredItems
    : undefined
  const facetBundle = buildCatalogFacetContext({
    catalog: bootstrap.catalog,
    query: input.deferredFacetQuery,
    searchText: input.deferredFacetSearchText,
    categories: bootstrap.categories,
    subcategories: bootstrap.catalog.listSubcategories(input.deferredFacetQuery.category),
    allSubcategories: bootstrap.allSubcategories,
    metrics: bootstrap.metrics,
    characters: bootstrap.characters,
    usableOnEquipment: bootstrap.usableOnEquipment,
    categoryImages: bootstrap.categoryImages,
    categoryImageUrl: () => null,
    filteredItemsOverride,
  })
  return { listing, facetBundle }
}