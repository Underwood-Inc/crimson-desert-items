/** @vitest-environment jsdom */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import {
  catalogTableSortButton,
  itemRowPinButton,
  installPromptStub,
  renderCatalogApp,
  resetCatalogTestStorage,
  stubCatalogBrowserLayout,
  waitForCatalogReady,
} from './catalogIntegrationHarness.tsx'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return { ...actual, catalogSliceWorkerEnabled: () => false }
})

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: Math.min(options.count, 12) }, (_, index) => ({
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
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

beforeAll(() => {
  stubCatalogBrowserLayout()
  window.scrollTo = () => {}
})

afterEach(() => {
  cleanup()
  resetCatalogTestStorage()
})

const crumbs = () => within(screen.getByRole('navigation', { name: CATALOG_COPY.groupNav }))

async function openGroup(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click((await screen.findAllByRole('button', { name }, { timeout: 60_000 }))[0]!)
}

describe('catalog navigation flows', () => {
  test('reports a catalog that cannot be opened', async () => {
    renderCatalogApp(async () => {
      throw new Error('disk is gone')
    })
    expect(await screen.findByText('disk is gone')).toBeInTheDocument()
    cleanup()
    renderCatalogApp(() => Promise.reject('nope'))
    expect(await screen.findByText(CATALOG_COPY.openFailed)).toBeInTheDocument()
  })

  test('explains a link to a missing item and offers installation', async () => {
    window.history.replaceState({}, '', '/#item=not-a-real-item')
    const prompt = vi.fn(async () => 'unavailable' as const)
    renderCatalogApp(async () => catalog, {
      installPrompt: { ...installPromptStub, canPrompt: () => true, prompt },
    })
    await waitForCatalogReady()
    expect(screen.getByText(/unknown item “not-a-real-item”/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: CATALOG_COPY.installApp }))
    expect(prompt).toHaveBeenCalled()
  }, 60_000)

  test('drills to a table, walks back up a level, and sorts the rows', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => catalog)
    await waitForCatalogReady()
    await openGroup(user, /^Abyss Gear.*items/i)
    await openGroup(user, /No slot/i)
    await screen.findByRole('navigation', { name: CATALOG_COPY.groupNav })
    await user.click(crumbs().getByRole('button', { name: /No slot/i }))
    await user.click(crumbs().getByRole('button', { name: /Abyss Gear/i }))
    expect(await screen.findByRole('button', { name: /No slot.*items/i }, { timeout: 60_000 })).toBeInTheDocument()
    await openGroup(user, /No slot/i)
    await screen.findByRole('list')
    const firstRow = () => document.querySelector('[data-detail-trigger]')!.textContent
    const ascending = firstRow()
    await user.click(catalogTableSortButton(/Name/))
    await waitFor(() => expect(firstRow()).not.toBe(ascending))
    await user.click(catalogTableSortButton(/Name/))
    await waitFor(() => expect(firstRow()).toBe(ascending))
    expect(crumbs().getByRole('button', { name: /No slot/i })).toBeInTheDocument()
  }, 120_000)

  test('pins item tooltips, compares them, and opens the full page', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => catalog)
    await waitForCatalogReady()
    await openGroup(user, /^Abyss Gear.*items/i)
    await openGroup(user, /No slot/i)
    await waitFor(() => expect(document.querySelectorAll('[data-detail-trigger]').length).toBeGreaterThan(1))
    const triggers = [...document.querySelectorAll<HTMLElement>('[data-detail-trigger]')]
    for (const trigger of triggers.slice(0, 2)) await user.click(itemRowPinButton(trigger))
    const compare = await screen.findAllByRole('button', { name: CATALOG_COPY.compareTooltip })
    await user.click(compare[0]!)
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getAllByRole('button', { name: CATALOG_COPY.closeCompare })[0]!)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.focus(document.querySelectorAll<HTMLElement>('[data-detail-trigger]')[2]!)
    await user.click((await screen.findAllByRole('button', { name: CATALOG_COPY.openFullDetails }))[0]!)
    await waitFor(() => expect(window.location.hash).toContain('item='))
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await user.click(await screen.findByRole('button', { name: /back/i }))
    await waitFor(() => expect(window.location.hash).not.toContain('item='))
  }, 120_000)
})
