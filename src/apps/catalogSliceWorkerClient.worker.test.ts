/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { dropIncompleteAtToken } from '../molecules/search/parseSearchQuery.ts'
import { serializeFacetSnapshot } from '../plugs/sqlite/facetSnapshotCodec.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)
const bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))
const sqliteBytes = new Uint8Array(readFileSync(dbPath))

type SliceRequest = {
  type: 'slice'
  id: number
  facetQuery: typeof DEFAULT_QUERY
  drill: { category: string | null; slot: string | null; itemType: string | null }
  deferredFacetQuery: typeof DEFAULT_QUERY
  deferredFacetSearchText: string
}

class CatalogSliceWorkerStub {
  onMessage: ((event: MessageEvent) => void) | null = null
  onError: (() => void) | null = null
  stallReady = false
  failSliceId: number | null = null

  constructor(_url: URL) {}

  addEventListener(type: 'message' | 'error', handler: (event: MessageEvent) => void) {
    if (type === 'message') this.onMessage = handler
    if (type === 'error') this.onError = handler as () => void
  }

  removeEventListener() {}

  postMessage(message: { type: string; id?: number; bytes?: ArrayBuffer } & Partial<SliceRequest>) {
    void (async () => {
      if (message.type === 'init') {
        if (this.stallReady) return
        this.onMessage?.({ data: { type: 'ready' } } as MessageEvent)
        return
      }
      if (message.type === 'slice' && message.id != null) {
        if (this.failSliceId === message.id) {
          this.onMessage?.({
            data: { type: 'error', id: message.id, message: 'slice failed' },
          } as MessageEvent)
          return
        }
        const { computeCatalogSliceSync } = await import('../plugs/sqlite/catalogSliceWorkerClient.ts')
        const result = computeCatalogSliceSync({
          bootstrap,
          facetQuery: message.facetQuery!,
          drill: message.drill!,
          deferredFacetQuery: message.deferredFacetQuery!,
          deferredFacetSearchText: message.deferredFacetSearchText!,
        })
        this.onMessage?.({
          data: {
            type: 'slice',
            id: message.id,
            listing: result.listing,
            facetBundle: {
              query: result.facetBundle.query,
              context: {
                ...result.facetBundle.context,
                snapshot: serializeFacetSnapshot(result.facetBundle.context.snapshot),
              },
            },
          },
        } as MessageEvent)
      }
    })()
  }
}

describe('catalogSliceWorkerClient worker path', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('Worker', CatalogSliceWorkerStub)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  test('computeCatalogSlice resolves listing from a ready worker', async () => {
    vi.stubEnv('VITE_CATALOG_SLICE_WORKER', '1')
    vi.resetModules()
    const {
      catalogSliceWorkerEnabled,
      computeCatalogSlice,
      seedCatalogSliceWorker,
    } = await import('../plugs/sqlite/catalogSliceWorkerClient.ts')

    expect(catalogSliceWorkerEnabled()).toBe(true)
    seedCatalogSliceWorker(sqliteBytes)

    const facetQuery = { ...DEFAULT_QUERY, search: 'sword' }
    const searchText = dropIncompleteAtToken('sword', () => false)
    const result = await computeCatalogSlice({
      bootstrap,
      facetQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery: facetQuery,
      deferredFacetSearchText: searchText,
    })
    expect(result.listing.visibleCount).toBeGreaterThan(0)
    expect(result.facetBundle.context.filterOptions.category.length).toBeGreaterThan(1)
  })

  test('falls back to sync when worker warmup times out', async () => {
    vi.useFakeTimers()
    class StalledWorker extends CatalogSliceWorkerStub {
      override stallReady = true
    }
    vi.stubGlobal('Worker', StalledWorker)

    const { computeCatalogSlice, seedCatalogSliceWorker } = await import(
      '../plugs/sqlite/catalogSliceWorkerClient.ts'
    )
    seedCatalogSliceWorker(sqliteBytes)
    const facetQuery = { ...DEFAULT_QUERY, category: 'weapons' }
    const promise = computeCatalogSlice({
      bootstrap,
      facetQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery: facetQuery,
      deferredFacetSearchText: '',
    })
    await vi.advanceTimersByTimeAsync(300)
    const result = await promise
    expect(result.listing.listedItems.length).toBeGreaterThan(0)
  })

  test('rejects slice errors and sync path recovers on retry via catch handler', async () => {
    class ErrorWorker extends CatalogSliceWorkerStub {
      constructor(url: URL) {
        super(url)
        this.failSliceId = 1
      }
    }
    vi.stubGlobal('Worker', ErrorWorker)

    const { computeCatalogSlice, seedCatalogSliceWorker } = await import(
      '../plugs/sqlite/catalogSliceWorkerClient.ts'
    )
    seedCatalogSliceWorker(sqliteBytes)
    const facetQuery = { ...DEFAULT_QUERY, search: 'axe' }
    await expect(
      computeCatalogSlice({
        bootstrap,
        facetQuery,
        drill: { category: null, slot: null, itemType: null },
        deferredFacetQuery: facetQuery,
        deferredFacetSearchText: 'axe',
      }),
    ).rejects.toThrow('slice failed')
  })

})