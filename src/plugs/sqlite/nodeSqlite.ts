import { DatabaseSync } from 'node:sqlite'
import type { SqlClient, SqlValue } from './sqlClient.ts'

export function openNodeSqlite(path: string): SqlClient {
  const db = new DatabaseSync(path, { readOnly: true })
  return {
    all<T>(sql: string, params: SqlValue[] = []): T[] {
      return db.prepare(sql).all(...params) as T[]
    },
    get<T>(sql: string, params: SqlValue[] = []): T | undefined {
      return db.prepare(sql).get(...params) as T | undefined
    },
  }
}
