/** Remove any cached responses for the catalog SQLite file so a stale SW entry cannot win again. */
export async function evictStaleSqliteCaches(): Promise<void> {
  if (typeof caches === 'undefined') return
  const keys = await caches.keys()
  await Promise.all(
    keys.map(async (cacheName) => {
      const cache = await caches.open(cacheName)
      const requests = await cache.keys()
      await Promise.all(
        requests.map((request) => {
          const path = new URL(request.url).pathname
          if (path.endsWith('crimson-desert-items.sqlite')) {
            return cache.delete(request)
          }
          return Promise.resolve(false)
        }),
      )
    }),
  )
}