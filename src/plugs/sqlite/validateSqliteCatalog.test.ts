import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { openNodeSqlite } from './nodeSqlite.ts'
import { assertSqliteCatalogSchema, SqliteCatalogValidationError } from './validateSqliteCatalog.ts'

const sourceSqlite = new URL('../../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

function sqliteMissingUsableOn(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sqlite-missing-usable-on-'))
  const path = join(dir, 'trimmed.sqlite')
  copyFileSync(sourceSqlite, path)
  const db = new DatabaseSync(path)
  db.exec('DROP TABLE item_usable_on')
  db.close()
  return path
}

describe('assertSqliteCatalogSchema', () => {
  test('accepts the committed production SQLite database', () => {
    const db = openNodeSqlite(sourceSqlite)
    expect(() => assertSqliteCatalogSchema(db)).not.toThrow()
  })

  test('rejects a database missing item_usable_on', () => {
    const path = sqliteMissingUsableOn()
    const dir = join(path, '..')
    try {
      const db = openNodeSqlite(path)
      try {
        assertSqliteCatalogSchema(db)
        expect.unreachable('expected validation to throw')
      } catch (error) {
        expect(error).toBeInstanceOf(SqliteCatalogValidationError)
        expect((error as SqliteCatalogValidationError).reason).toBe('missing_table')
        expect((error as SqliteCatalogValidationError).detail).toBe('item_usable_on')
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})