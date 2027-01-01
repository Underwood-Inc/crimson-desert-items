/** @vitest-environment jsdom */
import { describe, expect, test, vi } from 'vitest'

describe('bootstrapCatalogApp entry', () => {
  test('mounts App on #root and registers the service worker', async () => {
    const render = vi.fn()
    const registerServiceWorker = vi.fn()
    vi.doMock('react-dom/client', () => ({
      createRoot: () => ({ render }),
    }))
    vi.doMock('../plugs/browser/serviceWorkerRegistration.ts', () => ({
      registerServiceWorker,
    }))
    vi.doMock('../plugs/browser/browserInstallPrompt.ts', () => ({
      browserInstallPrompt: { canPrompt: () => false, subscribe: () => () => {}, prompt: async () => {} },
    }))
    vi.doMock('../plugs/browser/recentSearchStore.ts', () => ({
      browserRecentSearches: { read: () => [], remember: (v: string) => [v], remove: () => [], clear: () => [] },
    }))
    vi.doMock('../plugs/sqlite/openSqlite.ts', () => ({
      openItemCatalog: async () => ({ getMeta: () => ({ itemCount: 0 }) }),
    }))
    vi.doMock('../views/App.tsx', () => ({
      default: () => null,
    }))

    document.body.innerHTML = '<div id="root"></div>'
    await import('./bootstrapCatalogApp.ts')
    expect(render).toHaveBeenCalled()
    expect(registerServiceWorker).toHaveBeenCalled()
  })
})