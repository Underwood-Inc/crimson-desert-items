import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { DrillPath } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import type { CatalogBootstrap } from '../../recipes/loadCatalog.ts'
import { buildCatalogFacetContext } from '../../recipes/buildCatalogFacets.ts'
import { listCatalog, type CatalogListing } from '../../recipes/listCatalog.ts'
import { loadCatalog } from '../../recipes/loadCatalog.ts'
import { catalogQueriesEqual } from '../../molecules/catalog/catalogFilterState.ts'
import { serializeFacetSnapshot } from './facetSnapshotCodec.ts'
import { assertSqliteCatalogSchema } from './validateSqliteCatalog.ts'
import { SqliteItemCatalog } from './itemCatalog.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'

interface WorkerSliceRequest {
  type: 'slice'
  id: number
  facetQuery: ItemQuery
  drill: DrillPath
  deferredFacetQuery: ItemQuery
  deferredFacetSearchText: string
}

interface WorkerInitMessage {
  type: 'init'
  bytes: ArrayBuffer
}

type WorkerInMessage = WorkerInitMessage | WorkerSliceRequest

let bootstrap: CatalogBootstrap | null = null

function toSqlValue(value: unknown): SqlValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    value instanceof Uint8Array
  ) {
    return value
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0
  }
  return value == null ? null : String(value)
}

function buildSqliteClient(sqlite3: Awaited<ReturnType<typeof sqlite3InitModule>>, bytes: Uint8Array): SqlClient {
  const pointer = sqlite3.wasm.allocFromTypedArray(bytes)
  const db = new sqlite3.oo1.DB()
  if (!db.pointer) {
    throw new Error('SQLite database pointer is unavailable.')
  }
  const rc = sqlite3.capi.sqlite3_deserialize(
    db.pointer,
    'main',
    pointer,
    bytes.byteLength,
    bytes.byteLength,
    sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_READONLY,
  )
  db.checkRc(rc)
  return {
    all<T>(sql: string, params: SqlValue[] = []): T[] {
      const rows = db.exec({
        sql,
        bind: params,
        rowMode: 'object',
        returnValue: 'resultRows',
      })
      return rows.map((row) => {
        const mapped: Record<string, SqlValue> = {}
        for (const [key, value] of Object.entries(row)) {
          mapped[key] = toSqlValue(value)
        }
        return mapped as T
      })
    },
    get<T>(sql: string, params: SqlValue[] = []): T | undefined {
      return this.all<T>(sql, params)[0]
    },
  }
}

async function initDatabase(bytes: Uint8Array) {
  const sqlite3 = await sqlite3InitModule()
  const client = buildSqliteClient(sqlite3, bytes)
  assertSqliteCatalogSchema(client)
  const catalog = new SqliteItemCatalog(client)
  catalog.getMeta()
  bootstrap = loadCatalog(catalog)
}

function computeSlice(message: WorkerSliceRequest) {
  if (!bootstrap) {
    throw new Error('Catalog slice worker is not initialized.')
  }
  const listing = listCatalog({
    catalog: bootstrap.catalog,
    query: message.facetQuery,
    drill: message.drill,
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
  const filteredItemsOverride = catalogQueriesEqual(message.deferredFacetQuery, message.facetQuery)
    ? listing.filteredItems
    : undefined
  const facetBundle = buildCatalogFacetContext({
    catalog: bootstrap.catalog,
    query: message.deferredFacetQuery,
    searchText: message.deferredFacetSearchText,
    categories: bootstrap.categories,
    subcategories: bootstrap.catalog.listSubcategories(message.deferredFacetQuery.category),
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

function serializeListing(listing: CatalogListing) {
  return listing
}

function serializeFacetBundle(bundle: ReturnType<typeof buildCatalogFacetContext>) {
  return {
    query: bundle.query,
    context: {
      ...bundle.context,
      snapshot: serializeFacetSnapshot(bundle.context.snapshot),
    },
  }
}

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const message = event.data
  try {
    if (message.type === 'init') {
      await initDatabase(new Uint8Array(message.bytes))
      self.postMessage({ type: 'ready' })
      return
    }
    if (message.type === 'slice') {
      const { listing, facetBundle } = computeSlice(message)
      self.postMessage({
        type: 'slice',
        id: message.id,
        listing: serializeListing(listing),
        facetBundle: serializeFacetBundle(facetBundle),
      })
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      id: message.type === 'slice' ? message.id : undefined,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}