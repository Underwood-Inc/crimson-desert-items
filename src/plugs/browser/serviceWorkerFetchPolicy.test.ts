import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const serviceWorkerSource = readFileSync(
  new URL('./service-worker.js', import.meta.url),
  'utf8',
)

describe('service worker fetch policy', () => {
  test('navigations revalidate with the network instead of the HTTP cache', () => {
    const navigateBlock = serviceWorkerSource.slice(
      serviceWorkerSource.indexOf("request.mode === 'navigate'"),
      serviceWorkerSource.indexOf('const cached = await cache.match'),
    )
    expect(navigateBlock).toContain("cache: 'no-cache'")
  })

  test('non-navigation GETs still populate the cache after a successful fetch', () => {
    expect(serviceWorkerSource).toContain('if (fresh.ok) await cache.put(request, fresh.clone())')
  })

  test('install warns when the database never entered the cache', () => {
    expect(serviceWorkerSource).toContain('install finished without database in cache')
  })

  test('sqlite GETs match cache entries on the full URL including version query', () => {
    expect(serviceWorkerSource).toContain('function isSqliteDatabaseUrl(url)')
    expect(serviceWorkerSource).toContain('const sqliteRequest = isSqliteDatabaseUrl(url)')
    expect(serviceWorkerSource).toContain('sqliteRequest\n        ? await cache.match(request)')
    expect(serviceWorkerSource).toContain('await cache.match(request, { ignoreSearch: true })')
    expect(serviceWorkerSource).toMatch(
      /const cached = sqliteRequest\s+\? await cache\.match\(request\)\s+: await cache\.match\(request, \{ ignoreSearch: true \}\)/,
    )
    expect(serviceWorkerSource).toContain('if (sqliteRequest) {\n          throw error\n        }')
  })

  test('activate purges sqlite cache entries that do not match the canonical versioned URL', () => {
    expect(serviceWorkerSource).toContain('purgeStaleSqliteEntries')
  })
})