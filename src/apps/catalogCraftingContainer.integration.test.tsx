/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { browserRecentSearches } from '../plugs/browser/recentSearchStore.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { CatalogCrafting } from '../views/containers/CatalogCrafting.tsx'
import { stubCatalogBrowserLayout } from './catalogIntegrationHarness.tsx'

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: Math.min(options.count, 48) }, (_, index) => ({
        index,
        key: index,
        start: index * 52,
        size: 52,
        lane: 0,
      })),
    getTotalSize: () => options.count * 52,
    measureElement: vi.fn(),
    measure: vi.fn(),
    scrollToIndex: vi.fn(),
  }),
}))

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

let bootstrap: ReturnType<typeof loadCatalog>

beforeAll(() => {
  stubCatalogBrowserLayout()
  bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))
})

afterEach(() => {
  cleanup()
})

describe('CatalogCrafting container (integration)', () => {
  test('filters, sorts, selects recipes, and searches the crafting board', async () => {
    const user = userEvent.setup()
    const onSearchDebounced = vi.fn()
    const onSearchImmediate = vi.fn()
    render(
      <CatalogCrafting
        catalog={bootstrap.catalog}
        committedSearch=""
        assetBaseUrl="/"
        categories={bootstrap.categories}
        allSubcategories={bootstrap.allSubcategories}
        metrics={bootstrap.metrics}
        rarities={bootstrap.rarities}
        tiers={bootstrap.tiers}
        characters={bootstrap.characters}
        recentSearchStore={browserRecentSearches}
        onSearchDebounced={onSearchDebounced}
        onSearchImmediate={onSearchImmediate}
        searchSyncToken={0}
      />,
    )

    const listScroll = document.querySelector('[class*="craft-list-scroll"]')
    if (listScroll) {
      Object.defineProperty(listScroll, 'clientHeight', { configurable: true, value: 720 })
    }

    await user.click(screen.getByRole('button', { name: 'Complete profit' }))
    await user.click(screen.getByRole('button', { name: 'Incomplete' }))
    await user.click(screen.getByRole('button', { name: 'All craftable' }))
    await user.click(screen.getAllByRole('button', { name: /Profit/i })[0]!)

    const craftRows = document.querySelectorAll<HTMLButtonElement>('button[class*="craft-row"]')
    expect(craftRows.length).toBeGreaterThan(0)
    await user.click(craftRows[0]!)
    expect(screen.getByText(/Price rules/i)).toBeInTheDocument()

    expect(screen.getByPlaceholderText(/Search craftable recipes/i)).toBeInTheDocument()
  }, 120_000)
})