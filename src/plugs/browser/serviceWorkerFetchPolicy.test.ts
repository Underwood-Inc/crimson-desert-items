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
})