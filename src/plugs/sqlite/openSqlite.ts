import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { publicAssetUrl } from '../../molecules/catalog/publicAssets.ts'
import { evictStaleSqliteCaches } from './evictStaleSqliteCaches.ts'
import { SqliteItemCatalog } from './itemCatalog.ts'
import {
  sqliteDatabaseRelativeFetchPath,
  sqliteDatabaseVersionQuery,
} from './sqliteDatabaseAsset.ts'
import { assertSqliteCatalogSchema, SqliteCatalogValidationError } from './validateSqliteCatalog.ts'
import type { ItemCatalog } from '../../sockets/ItemCatalog.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'
import {
  catalogSliceWorkerEnabled,
  seedCatalogSliceWorker,
  warmCatalogSliceWorker,
} from './catalogSliceWorkerClient.ts'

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

async function fetchSqliteBytes(
  absoluteUrl: string,
  cacheMode: RequestCache,
): Promise<Uint8Array> {
  const response = await fetch(absoluteUrl, { cache: cacheMode })
  if (!response.ok) {
    throw new Error(`Failed to load SQLite database (${response.status}).`)
  }
  return new Uint8Array(await response.arrayBuffer())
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

function openValidatedCatalog(
  sqlite3: Awaited<ReturnType<typeof sqlite3InitModule>>,
  bytes: Uint8Array,
): ItemCatalog {
  const client = buildSqliteClient(sqlite3, bytes)
  assertSqliteCatalogSchema(client)
  const catalog = new SqliteItemCatalog(client)
  catalog.getMeta()
  if (catalogSliceWorkerEnabled()) {
    seedCatalogSliceWorker(bytes)
    warmCatalogSliceWorker()
  }
  return catalog
}

function isStaleCatalogError(cause: unknown): boolean {
  if (cause instanceof SqliteCatalogValidationError) return true
  if (cause instanceof Error) {
    const message = cause.message
    return (
      message.includes('no such table') ||
      message.includes('SQLITE_ERROR') ||
      message.includes('Unsupported schema version') ||
      message.includes('Item count mismatch')
    )
  }
  return false
}

export async function openItemCatalog(assetBaseUrl: string): Promise<ItemCatalog> {
  const sqlite3 = await sqlite3InitModule()
  const versionedPath = sqliteDatabaseRelativeFetchPath()
  const versionedUrl = publicAssetUrl(versionedPath, assetBaseUrl)

  try {
    const bytes = await fetchSqliteBytes(versionedUrl, 'no-store')
    return openValidatedCatalog(sqlite3, bytes)
  } catch (firstError) {
    if (!isStaleCatalogError(firstError)) {
      throw firstError
    }
  }

  await evictStaleSqliteCaches()
  const recoveryUrl = `${versionedUrl}&r=${Date.now()}`
  const bytes = await fetchSqliteBytes(recoveryUrl, 'reload')
  try {
    return openValidatedCatalog(sqlite3, bytes)
  } catch (recoveryError) {
    if (recoveryError instanceof Error && recoveryError.message.includes('no such table')) {
      throw new Error(
        `SQLite database is outdated (missing schema). ${recoveryError.message} Refresh again after the app updates.`,
      )
    }
    throw recoveryError
  }
}

/** @internal Exported for unit tests. */
export function sqliteDatabaseUrlForBase(assetBaseUrl: string): string {
  return publicAssetUrl(sqliteDatabaseRelativeFetchPath(), assetBaseUrl)
}

/** @internal Exported for unit tests. */
export { sqliteDatabaseVersionQuery }