import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sqliteDatabaseRelativeFetchPath } from './sqliteDatabaseAsset.ts'

const sourceSqlite = new URL('../../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const productionSqlite = readFileSync(sourceSqlite)

function buildStaleSqliteWithoutUsableOn(): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), 'sqlite-stale-open-'))
  const path = join(dir, 'stale.sqlite')
  copyFileSync(sourceSqlite, path)
  const db = new DatabaseSync(path)
  db.exec('DROP TABLE item_usable_on')
  db.close()
  const bytes = new Uint8Array(readFileSync(path))
  rmSync(dir, { recursive: true, force: true })
  return bytes
}

describe('openItemCatalog stale database recovery', () => {
  const originalFetch = globalThis.fetch
  const originalCaches = globalThis.caches

  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    globalThis.caches = originalCaches
    vi.restoreAllMocks()
  })

  test('refetches after a stale cached database fails schema validation', async () => {
    const stale = buildStaleSqliteWithoutUsableOn()
    const versionedSuffix = sqliteDatabaseRelativeFetchPath()
    let sqliteFetchCount = 0

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('sqlite-wasm') || url.endsWith('.wasm')) {
        return originalFetch(input, init)
      }
      if (url.includes('crimson-desert-items.sqlite')) {
        sqliteFetchCount += 1
        const body = sqliteFetchCount === 1 ? stale : productionSqlite
        return new Response(body, { status: 200, headers: { 'content-type': 'application/x-sqlite3' } })
      }
      return originalFetch(input, init)
    }) as typeof fetch

    globalThis.caches = {
      keys: async () => [],
      open: async () =>
        ({
          keys: async () => [],
          delete: async () => true,
        }) as Cache,
    } as CacheStorage

    const { openItemCatalog } = await import('./openSqlite.ts')
    const catalog = await openItemCatalog('./')
    expect(sqliteFetchCount).toBe(2)
    expect(catalog.listUsableOnEquipment().length).toBeGreaterThan(0)
  }, 60_000)

  test('rethrows non-validation fetch failures without recovery', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 503 })) as typeof fetch
    globalThis.caches = {
      keys: async () => [],
      open: async () =>
        ({
          keys: async () => [],
          delete: async () => true,
        }) as Cache,
    } as CacheStorage

    const { openItemCatalog } = await import('./openSqlite.ts')
    await expect(openItemCatalog('./')).rejects.toThrow(/503/)
  })

  test('evicts caches and surfaces outdated schema copy after failed recovery', async () => {
    const stale = buildStaleSqliteWithoutUsableOn()
    let sqliteFetchCount = 0
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('sqlite-wasm') || url.endsWith('.wasm')) {
        return originalFetch(input, init)
      }
      if (url.includes('crimson-desert-items.sqlite')) {
        sqliteFetchCount += 1
        return new Response(stale, {
          status: 200,
          headers: { 'content-type': 'application/x-sqlite3' },
        })
      }
      return originalFetch(input, init)
    }) as typeof fetch

    const evicted: string[] = []
    globalThis.caches = {
      keys: async () => ['cache-a'],
      open: async () =>
        ({
          keys: async () => [new Request('https://cdn.test/data/crimson-desert-items.sqlite')],
          delete: async (req: Request) => {
            evicted.push(new URL(req.url).pathname)
            return true
          },
        }) as Cache,
    } as CacheStorage

    const { openItemCatalog } = await import('./openSqlite.ts')
    await expect(openItemCatalog('./')).rejects.toThrow(/missing required table|outdated/)
    expect(sqliteFetchCount).toBeGreaterThan(1)
    expect(evicted.length).toBe(1)
  }, 60_000)
})