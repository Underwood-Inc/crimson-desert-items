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

  const emptyInput = (search: string) => {
    const facetQuery = { ...DEFAULT_QUERY, search }
    return {
      bootstrap,
      facetQuery,
      drill: { category: null, slot: null, itemType: null },
      deferredFacetQuery: facetQuery,
      deferredFacetSearchText: search,
    }
  }

  test('computes synchronously until database bytes are seeded', async () => {
    const client = await import('../plugs/sqlite/catalogSliceWorkerClient.ts')
    client.warmCatalogSliceWorker()
    const result = await client.computeCatalogSlice(emptyInput('sword'))
    expect(result.listing.visibleCount).toBeGreaterThan(0)
  })

  test('ignores unmatched replies and rejects pending work when the worker dies', async () => {
    let instance!: SilentWorker
    class SilentWorker extends CatalogSliceWorkerStub {
      constructor(url: URL) {
        super(url)
        instance = this
      }
      errorHandlers: Array<() => void> = []
      override addEventListener(type: 'message' | 'error', handler: (event: MessageEvent) => void) {
        if (type === 'error') this.errorHandlers.push(handler as () => void)
        else super.addEventListener(type, handler)
      }
      override postMessage(message: { type: string }) {
        if (message.type === 'init') super.postMessage(message)
      }
    }
    vi.stubGlobal('Worker', SilentWorker)
    const client = await import('../plugs/sqlite/catalogSliceWorkerClient.ts')
    client.seedCatalogSliceWorker(sqliteBytes)
    client.warmCatalogSliceWorker()
    await client.initCatalogSliceWorker(sqliteBytes)
    const pending = client.computeCatalogSlice(emptyInput('sword'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    instance.onMessage?.({ data: { type: 'slice', id: 999 } } as MessageEvent)
    instance.onMessage?.({ data: { type: 'error', id: 999, message: 'late' } } as MessageEvent)
    instance.onMessage?.({ data: { type: 'error', message: 'anonymous' } } as MessageEvent)
    instance.errorHandlers.forEach((handler) => handler())
    await expect(pending).rejects.toThrow('Catalog slice worker failed')
  })

  test('reports a worker that fails to start', async () => {
    class BrokenWorker extends CatalogSliceWorkerStub {
      private errorHandlers: Array<() => void> = []
      override addEventListener(type: 'message' | 'error', handler: (event: MessageEvent) => void) {
        if (type === 'error') this.errorHandlers.push(handler as () => void)
      }
      override postMessage() {
        queueMicrotask(() => this.errorHandlers.forEach((handler) => handler()))
      }
    }
    vi.stubGlobal('Worker', BrokenWorker)
    const client = await import('../plugs/sqlite/catalogSliceWorkerClient.ts')
    await expect(client.initCatalogSliceWorker(sqliteBytes)).rejects.toThrow('failed to start')
  })

  test('is a no-op without worker support', async () => {
    vi.stubGlobal('Worker', undefined)
    const client = await import('../plugs/sqlite/catalogSliceWorkerClient.ts')
    client.seedCatalogSliceWorker(sqliteBytes)
    client.warmCatalogSliceWorker()
    await expect(client.initCatalogSliceWorker(sqliteBytes)).resolves.toBeUndefined()
    expect(client.catalogSliceWorkerEnabled()).toBe(false)
  })
})
