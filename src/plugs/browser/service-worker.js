const CACHE = 'crimson-desert-items-__CACHE_VERSION__'
const PRECACHE = __PRECACHE__
const SQLITE = '__SQLITE_FETCH_PATH__'

function scoped(path) {
  return new URL(path, self.registration.scope).href
}

function isSqliteDatabaseUrl(url) {
  return url.pathname.endsWith('crimson-desert-items.sqlite')
}

/** @returns {Promise<boolean>} */
async function cacheOne(cache, path) {
  const url = scoped(path)
  try {
    const response = await fetch(url, { cache: 'reload' })
    if (!response.ok) {
      console.warn(`[sw] precache skipped ${path} (${response.status})`)
      return false
    }
    await cache.put(url, response)
    return true
  } catch (error) {
    console.warn(`[sw] precache failed ${path}`, error)
    return false
  }
}

async function cacheBatch(cache, paths) {
  const size = 40
  for (let index = 0; index < paths.length; index += size) {
    const batch = paths.slice(index, index + size)
    await Promise.all(batch.map((path) => cacheOne(cache, path)))
  }
}

/** @param {Cache} cache */
async function purgeStaleSqliteEntries(cache) {
  const canonical = scoped(SQLITE)
  const keys = await cache.keys()
  await Promise.all(
    keys.map((request) => {
      const url = new URL(request.url)
      if (!isSqliteDatabaseUrl(url)) return Promise.resolve(false)
      if (request.url === canonical) return Promise.resolve(false)
      return cache.delete(request)
    }),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await cacheBatch(cache, PRECACHE)
      if (!(await cache.match(scoped(SQLITE)))) {
        console.warn('[sw] install finished without database in cache; first fetch will retry')
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      const cache = await caches.open(CACHE)
      await purgeStaleSqliteEntries(cache)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (!url.href.startsWith(self.registration.scope)) return

  const sqliteRequest = isSqliteDatabaseUrl(url)

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      if (request.mode === 'navigate') {
        try {
          const fresh = await fetch(request, { cache: 'no-cache' })
          if (fresh.ok) {
            await cache.put(scoped('./index.html'), fresh.clone())
          }
          return fresh
        } catch (error) {
          const cachedPage =
            (await cache.match(scoped('./index.html'))) || (await cache.match(scoped('./')))
          if (cachedPage) return cachedPage
          throw error
        }
      }

      const cached = sqliteRequest
        ? await cache.match(request)
        : await cache.match(request, { ignoreSearch: true })
      if (cached) return cached

      try {
        const fresh = await fetch(request)
        if (fresh.ok) await cache.put(request, fresh.clone())
        return fresh
      } catch (error) {
        if (sqliteRequest) {
          throw error
        }
        const fallback = await cache.match(request, { ignoreSearch: true })
        if (fallback) return fallback
        throw error
      }
    })(),
  )
})