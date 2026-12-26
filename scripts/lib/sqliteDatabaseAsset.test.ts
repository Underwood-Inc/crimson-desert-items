import { writeFileSync } from 'node:fs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import {
  computeSqliteContentSha256,
  sqliteDatabasePrecacheUrl,
  sqliteDatabaseRelativeFetchPath,
} from './sqliteDatabaseAsset.mjs'

describe('sqliteDatabaseAsset build helpers', () => {
  test('content hash changes when database bytes change', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sqlite-hash-'))
    const path = join(dir, 'db.sqlite')
    try {
      writeFileSync(path, 'version-a')
      const a = computeSqliteContentSha256(path)
      writeFileSync(path, 'version-b')
      const b = computeSqliteContentSha256(path)
      expect(a).not.toBe(b)
      expect(sqliteDatabaseRelativeFetchPath(a)).toBe(`data/crimson-desert-items.sqlite?v=${a}`)
      expect(sqliteDatabasePrecacheUrl(a)).toBe(`./data/crimson-desert-items.sqlite?v=${a}`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})