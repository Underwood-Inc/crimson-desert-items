import type { SqlClient } from './sqlClient.ts'
import { REQUIRED_SQLITE_TABLES } from './sqliteDatabaseAsset.ts'

export class SqliteCatalogValidationError extends Error {
  readonly reason: 'missing_table' | 'meta'
  readonly detail?: string

  constructor(reason: 'missing_table' | 'meta', message: string, detail?: string) {
    super(message)
    this.name = 'SqliteCatalogValidationError'
    this.reason = reason
    this.detail = detail
  }
}

export function assertSqliteCatalogSchema(db: SqlClient): void {
  for (const table of REQUIRED_SQLITE_TABLES) {
    const row = db.get<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
      [table],
    )
    if (!row) {
      throw new SqliteCatalogValidationError('missing_table', `SQLite database is missing required table: ${table}`, table)
    }
  }

  const rows = db.all<{ key: string; value: string }>('SELECT key, value FROM meta')
  const meta = new Map(rows.map((row) => [row.key, row.value]))
  const schemaVersion = meta.get('schema_version') ?? ''
  const itemCount = Number(meta.get('item_count') ?? '0')
  if (schemaVersion !== '1.0.0') {
    throw new SqliteCatalogValidationError(
      'meta',
      `Unsupported schema version: ${schemaVersion || '(missing)'}`,
      schemaVersion,
    )
  }
  const actual = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')
  if (!actual || actual.n !== itemCount) {
    throw new SqliteCatalogValidationError(
      'meta',
      `Item count mismatch: expected ${itemCount}, found ${actual?.n ?? 0}.`,
    )
  }
}