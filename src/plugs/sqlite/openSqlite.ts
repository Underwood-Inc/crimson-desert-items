import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { publicAssetUrl } from '../../molecules/catalog/publicAssets.ts'
import { SqliteItemCatalog } from './itemCatalog.ts'
import type { ItemCatalog } from '../../sockets/ItemCatalog.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'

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

export async function openItemCatalog(assetBaseUrl: string): Promise<ItemCatalog> {
  const sqlite3 = await sqlite3InitModule()
  const response = await fetch(publicAssetUrl('data/crimson-desert-items.sqlite', assetBaseUrl), {
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error(`Failed to load SQLite database (${response.status}).`)
  }

  const bytes = new Uint8Array(await response.arrayBuffer())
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

  const client: SqlClient = {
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

  const catalog = new SqliteItemCatalog(client)
  catalog.getMeta()
  return catalog
}
