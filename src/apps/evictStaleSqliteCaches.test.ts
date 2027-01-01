import { afterEach, describe, expect, test, vi } from 'vitest'
import { evictStaleSqliteCaches } from '../plugs/sqlite/evictStaleSqliteCaches.ts'

describe('evictStaleSqliteCaches', () => {
  const originalCaches = globalThis.caches

  afterEach(() => {
    globalThis.caches = originalCaches
    vi.restoreAllMocks()
  })

  test('no-ops when CacheStorage is unavailable', async () => {
    // @ts-expect-error test stub
    globalThis.caches = undefined
    await expect(evictStaleSqliteCaches()).resolves.toBeUndefined()
  })

  test('deletes cached requests for the catalog sqlite file', async () => {
    const deleted: string[] = []
    const cache = {
      keys: async () => [
        new Request('https://example.test/data/crimson-desert-items.sqlite'),
        new Request('https://example.test/styles.css'),
      ],
      delete: async (request: Request) => {
        deleted.push(new URL(request.url).pathname)
        return true
      },
    }
    globalThis.caches = {
      keys: async () => ['v1'],
      open: async () => cache as Cache,
    } as CacheStorage

    await evictStaleSqliteCaches()
    expect(deleted).toEqual(['/data/crimson-desert-items.sqlite'])
  })
})