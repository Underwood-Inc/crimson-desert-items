/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import App from '../views/App.tsx'
import { browserRecentSearches } from '../plugs/browser/recentSearchStore.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return { ...actual, catalogSliceWorkerEnabled: () => false }
})

import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

const installPrompt = {
  canPrompt: () => false,
  subscribe: () => () => {},
  prompt: async () => {},
}

function matchMediaStub() {
  return {
    matches: false,
    media: '',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }
}

beforeAll(() => {
  vi.stubGlobal('matchMedia', () => matchMediaStub())
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
})

afterEach(() => {
  cleanup()
  window.location.hash = ''
})

describe('catalog app integration', () => {
  test('loads SQLite catalog, searches, and toggles crafting helper', async () => {
    const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
    const user = userEvent.setup()
    render(
      <App
        openCatalog={async () => catalog}
        recentSearches={browserRecentSearches}
        installPrompt={installPrompt}
        assetBaseUrl="/"
      />,
    )

    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Crafting helper' })).toBeEnabled(),
      { timeout: 60_000 },
    )

    expect(await screen.findByText(/7,882 items/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Crafting helper' }))
    expect(screen.getByRole('button', { name: 'Back to catalog' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    expect(screen.getByRole('button', { name: 'Crafting helper' })).toBeInTheDocument()
  }, 120_000)
})