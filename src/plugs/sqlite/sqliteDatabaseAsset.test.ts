import { describe, expect, test } from 'vitest'
import {
  SQLITE_DATABASE_CONTENT_SHA256,
  sqliteDatabaseRelativeFetchPath,
  sqliteDatabaseVersionQuery,
} from './sqliteDatabaseAsset.ts'

describe('sqlite database asset versioning', () => {
  test('embeds the content SHA-256 in the fetch query string', () => {
    expect(SQLITE_DATABASE_CONTENT_SHA256).toMatch(/^[a-f0-9]{64}$/)
    expect(sqliteDatabaseVersionQuery()).toBe(`v=${SQLITE_DATABASE_CONTENT_SHA256}`)
    expect(sqliteDatabaseRelativeFetchPath()).toBe(
      `data/crimson-desert-items.sqlite?v=${SQLITE_DATABASE_CONTENT_SHA256}`,
    )
  })
})