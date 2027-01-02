import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { SqlClient, SqlValue } from './sqlClient.ts'

function sqlitePathForVitestWorker(filePath: string): string {
  if (process.env.VITEST !== 'true') return filePath
  const workerId = process.env.VITEST_WORKER_ID ?? String(process.pid)
  const hash = createHash('sha256').update(filePath).digest('hex').slice(0, 12)
  const sourceMtime = statSync(filePath).mtimeMs
  const dest = path.join(tmpdir(), `crimson-desert-items-test-w${workerId}-${hash}-${sourceMtime}.sqlite`)
  if (!existsSync(dest)) {
    copyFileSync(filePath, dest)
  }
  return dest
}

export function openNodeSqlite(dbPath: string): SqlClient {
  const resolved = sqlitePathForVitestWorker(dbPath)
  const db = new DatabaseSync(resolved, { readOnly: true })
  return {
    all<T>(sql: string, params: SqlValue[] = []): T[] {
      return db.prepare(sql).all(...params) as T[]
    },
    get<T>(sql: string, params: SqlValue[] = []): T | undefined {
      return db.prepare(sql).get(...params) as T | undefined
    },
  }
}