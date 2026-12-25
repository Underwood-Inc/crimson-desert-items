import { createElement, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { browserInstallPrompt } from '../plugs/browser/browserInstallPrompt.ts'
import { browserRecentSearches } from '../plugs/browser/recentSearchStore.ts'
import { registerServiceWorker } from '../plugs/browser/serviceWorkerRegistration.ts'
import { openItemCatalog } from '../plugs/sqlite/openSqlite.ts'
import App from '../views/App.tsx'
import '../styles/index.scss'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root was not found.')
}

const assetBaseUrl = import.meta.env.BASE_URL

createRoot(rootElement).render(
  createElement(
    StrictMode,
    null,
    createElement(App, {
      openCatalog: () => openItemCatalog(assetBaseUrl),
      recentSearches: browserRecentSearches,
      installPrompt: browserInstallPrompt,
      assetBaseUrl,
    }),
  ),
)

registerServiceWorker()
