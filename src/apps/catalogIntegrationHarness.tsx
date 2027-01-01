import { render } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import App from '../views/App.tsx'
import { browserRecentSearches } from '../plugs/browser/recentSearchStore.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export const SORCERERS_STAFF_ID = 'sorcerers-staff'

export const installPromptStub = {
  canPrompt: () => false,
  subscribe: () => () => {},
  prompt: async () => 'unavailable' as const,
}

function matchMediaStub(matches = false) {
  return {
    matches,
    media: '',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }
}

export function stubCatalogBrowserLayout(options?: { mobile?: boolean }) {
  const mobile = options?.mobile ?? false
  globalThis.matchMedia = (query: string) =>
    matchMediaStub(mobile && query.includes('max-width'))
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as typeof ResizeObserver
}

export function renderCatalogApp(openCatalog: () => Promise<ItemCatalog>): RenderResult {
  return render(
    <App
      openCatalog={openCatalog}
      recentSearches={browserRecentSearches}
      installPrompt={installPromptStub}
      assetBaseUrl="/"
    />,
  )
}