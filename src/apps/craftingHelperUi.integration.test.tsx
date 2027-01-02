/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCraftingBoard } from '../recipes/buildCraftingBoard.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { CraftingHelper } from '../views/components/CraftingHelper.tsx'
import { stubCatalogBrowserLayout } from './catalogIntegrationHarness.tsx'

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: Math.min(options.count, 40) }, (_, index) => ({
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

let catalog: SqliteItemCatalog

beforeAll(() => {
  stubCatalogBrowserLayout()
  catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
})

afterEach(() => {
  cleanup()
})

describe('crafting helper UI (integration)', () => {
  test('filters, sorts, and opens recipe detail panes from stored board rows', async () => {
    const user = userEvent.setup()
    const board = buildCraftingBoard(catalog, { search: 'shield', filter: 'all', sortDirection: 'desc' }, null)
    expect(board.rows.length).toBeGreaterThan(3)
    const onSelect = vi.fn()
    const { rerender } = render(
      <CraftingHelper
        summaryShort="summary"
        summaryText="summary long"
        filter="all"
        sortDirection="desc"
        rows={board.rows.slice(0, 40)}
        selectedId={null}
        onFilter={() => undefined}
        onSortProfit={() => undefined}
        onSelect={onSelect}
        itemImageUrl={() => null}
        materialImageUrl={() => null}
        materialItemId={() => null}
        assetBaseUrl="/"
      />,
    )
    const listScroll = document.querySelector('[class*="craft-list-scroll"]')
    if (listScroll) {
      Object.defineProperty(listScroll, 'clientHeight', { configurable: true, value: 640 })
    }
    const craftButtons = document.querySelectorAll<HTMLButtonElement>('button[class*="craft-row"]')
    expect(craftButtons.length).toBeGreaterThan(0)
    await user.click(craftButtons[0]!)
    expect(onSelect).toHaveBeenCalled()

    const completeBoard = buildCraftingBoard(
      catalog,
      { search: 'shield', filter: 'complete', sortDirection: 'asc' },
      board.rows[0]?.itemId ?? null,
    )
    rerender(
      <CraftingHelper
        summaryShort="summary"
        summaryText="summary long"
        filter="complete"
        sortDirection="asc"
        rows={completeBoard.rows.slice(0, 24)}
        selectedId={completeBoard.selected?.itemId ?? null}
        onFilter={() => undefined}
        onSortProfit={() => undefined}
        onSelect={onSelect}
        itemImageUrl={() => '/icon.png'}
        materialImageUrl={() => '/mat.png'}
        materialItemId={() => 'iron-ore'}
        assetBaseUrl="/"
      />,
    )
    expect(screen.getByText(/Price rules/i)).toBeInTheDocument()
    const vendorDetails = document.querySelector('details[class*="craft-vendor-prices"]')
    if (vendorDetails) {
      await user.click(vendorDetails.querySelector('summary')!)
    }
  }, 120_000)

  test('switches incomplete filter and toggles profit sort', async () => {
    const user = userEvent.setup()
    const board = buildCraftingBoard(catalog, { search: '', filter: 'all', sortDirection: 'desc' }, null)
    const onFilter = vi.fn()
    const onSortProfit = vi.fn()
    render(
      <CraftingHelper
        summaryShort="summary"
        summaryText="summary long"
        filter="all"
        sortDirection="desc"
        rows={board.rows.slice(0, 30)}
        selectedId={null}
        onFilter={onFilter}
        onSortProfit={onSortProfit}
        onSelect={() => undefined}
        itemImageUrl={() => null}
        materialImageUrl={() => null}
        materialItemId={() => null}
        assetBaseUrl="/"
      />,
    )
    const incomplete = screen.getByRole('button', { name: /Incomplete/i })
    await user.click(incomplete)
    expect(onFilter).toHaveBeenCalledWith('incomplete')
    const sortButtons = document.querySelectorAll('button')
    const sortProfit = [...sortButtons].find((button) => button.textContent?.includes('Profit'))
    if (sortProfit) await user.click(sortProfit)
    expect(onSortProfit).toHaveBeenCalled()
  })
})