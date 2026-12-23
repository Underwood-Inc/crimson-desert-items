const CACHE = 'crimson-desert-items-__CACHE_VERSION__'
const PRECACHE = __PRECACHE__
const SQLITE = './data/crimson-desert-items.sqlite'

function scoped(path) {
  return new URL(path, self.registration.scope).href
}

async function cacheOne(cache, path) {
  const url = scoped(path)
  const response = await fetch(url, { cache: 'reload' })
  if (!response.ok) {
    throw new Error(`Failed to cache ${path} (${response.status})`)
  }
  await cache.put(url, response)
}

async function cacheBatch(cache, paths) {
  const size = 40
  for (let index = 0; index < paths.length; index += size) {
    const batch = paths.slice(index, index + size)
    await Promise.all(
      batch.map(async (path) => {
        try {
          await cacheOne(cache, path)
        } catch {
          await cacheOne(cache, path)
        }
      }),
    )
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const shell = PRECACHE.filter((path) => !path.startsWith('./icons/'))
      const icons = PRECACHE.filter((path) => path.startsWith('./icons/'))
      await cacheBatch(cache, shell)
      await cacheOne(cache, SQLITE)
      await cacheBatch(cache, icons)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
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

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      if (request.mode === 'navigate') {
        const cachedPage =
          (await cache.match(scoped('./index.html'))) || (await cache.match(scoped('./')))
        if (cachedPage) return cachedPage
      }

      const cached = await cache.match(request, { ignoreSearch: true })
      if (cached) return cached

      try {
        const fresh = await fetch(request)
        if (fresh.ok) await cache.put(request, fresh.clone())
        return fresh
      } catch (error) {
        const fallback = await cache.match(request, { ignoreSearch: true })
        if (fallback) return fallback
        throw error
      }
    })(),
  )
})
