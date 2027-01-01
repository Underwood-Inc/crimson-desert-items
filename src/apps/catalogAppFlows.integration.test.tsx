/** @vitest-environment jsdom */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import {
  catalogSearchInput,
  catalogTableSortButton,
  drillAbyssGearTable,
  ensureCatalogListViewport,
  firstCatalogItemRowTrigger,
  itemRowPinButton,
  pickFilterOption,
  renderCatalogApp,
  resetCatalogTestStorage,
  stubCatalogBrowserLayout,
  waitForCatalogReady,
  waitForItemTable,
} from './catalogIntegrationHarness.tsx'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return { ...actual, catalogSliceWorkerEnabled: () => false }
})

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: options.count }, (_, index) => ({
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

let sharedCatalog: SqliteItemCatalog

beforeAll(() => {
  stubCatalogBrowserLayout()
  sharedCatalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
})

function openTestCatalog() {
  return Promise.resolve(sharedCatalog)
}

afterEach(() => {
  cleanup()
  resetCatalogTestStorage()
  stubCatalogBrowserLayout()
})

describe('catalog app flows (integration)', () => {
  test('category weapons drill reaches item table and name sort toggles', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()

    await pickFilterOption(user, CATALOG_COPY.category, /Weapons/i)
    await waitForItemTable()
    ensureCatalogListViewport()

    const before = screen.getByText(/Showing \d+ of/i).textContent
    await user.click(catalogTableSortButton('Name'))
    await waitFor(() => {
      expect(screen.getByText(/Showing \d+ of/i).textContent).toBe(before)
    })
    expect(catalogTableSortButton('Name')).toBeInTheDocument()
  }, 120_000)

  test('abyss gear exposes usable on filter in the toolbar', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await drillAbyssGearTable(user)
    ensureCatalogListViewport()

    expect(screen.getAllByRole('button', { name: CATALOG_COPY.usableOnEquipment }).length).toBeGreaterThan(0)
    await pickFilterOption(user, CATALOG_COPY.usableOnEquipment, /Weapon/i, { searchInMenu: 'Weapon' })
    await waitFor(() => expect(screen.getByText(/Showing \d+ of/i)).toBeInTheDocument())
  }, 120_000)

  test('rarity filter narrows weapons table results', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await pickFilterOption(user, CATALOG_COPY.category, /Weapons/i)
    await waitForItemTable()
    const before = screen.getByText(/Showing \d+ of/i).textContent
    await pickFilterOption(user, CATALOG_COPY.rarity, /Common/i)
    await waitFor(() => {
      expect(screen.getByText(/Showing \d+ of/i).textContent).not.toBe(before)
    })
  }, 120_000)

  test('more filters subcategory changes weapons table counts', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await pickFilterOption(user, CATALOG_COPY.category, /Weapons/i)
    await waitForItemTable()
    const before = screen.getByText(/Showing \d+ of/i).textContent
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.moreFilters }))
    await pickFilterOption(user, CATALOG_COPY.subcategory, /Axe/i, { searchInMenu: 'Axe' })
    await waitFor(() => {
      expect(screen.getByText(/Showing \d+ of/i).textContent).not.toBe(before)
    })
  }, 120_000)

  test('install prompt button triggers browser install hook', async () => {
    const prompt = vi.fn(async () => 'accepted' as const)
    let subscribers: Array<() => void> = []
    renderCatalogApp(openTestCatalog, {
      installPrompt: {
        canPrompt: () => true,
        subscribe: (listener) => {
          subscribers.push(listener)
          return () => {
            subscribers = subscribers.filter((entry) => entry !== listener)
          }
        },
        prompt,
      },
    })
    subscribers.forEach((listener) => listener())
    await waitForCatalogReady()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.installApp }))
    await waitFor(() => expect(prompt).toHaveBeenCalled())
  }, 120_000)

  test('catalog open failure renders status message', async () => {
    renderCatalogApp(async () => {
      throw new Error('db missing')
    })
    expect(await screen.findByText('db missing', {}, { timeout: 30_000 })).toBeInTheDocument()
  }, 60_000)

  test('unknown item hash shows missing detail notice', async () => {
    window.location.hash = '#item=not-a-real-item-id'
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    expect(await screen.findByText(/unknown item/i, {}, { timeout: 60_000 })).toBeInTheDocument()
  }, 120_000)

  test('table hover and focus show tooltip; pin supports compare dialog', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await drillAbyssGearTable(user)
    ensureCatalogListViewport()

    await waitFor(() => expect(firstCatalogItemRowTrigger()).toBeInTheDocument(), { timeout: 30_000 })

    const first = firstCatalogItemRowTrigger()
    fireEvent.mouseEnter(first)
    await waitFor(() => expect(screen.getByRole('tooltip')).toBeInTheDocument(), { timeout: 15_000 })

    fireEvent.focus(first)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    await user.click(itemRowPinButton(first))

    const triggers = document.querySelectorAll<HTMLElement>('[data-detail-trigger]')
    expect(triggers.length).toBeGreaterThan(1)
    const second = triggers[1]!
    await user.click(itemRowPinButton(second))

    const compareButtons = screen.getAllByRole('button', { name: CATALOG_COPY.compareTooltip })
    await user.click(compareButtons[0]!)
    expect(screen.getByRole('dialog', { name: CATALOG_COPY.compareTitle })).toBeInTheDocument()
  }, 180_000)

  test('crafting helper filters, searches, and selects a recipe row', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()

    await user.click(screen.getByRole('button', { name: 'Crafting helper' }))
    expect(screen.getByText(/craftable recipes/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Complete profit' }))
    await user.click(screen.getByRole('button', { name: 'Incomplete' }))
    await user.click(screen.getByRole('button', { name: 'All craftable' }))

    const profitHeader = screen.getAllByRole('button', { name: /Profit/i })[0]!
    await user.click(profitHeader)

    const listScroll = document.querySelector('[class*="craft-list-scroll"]')
    if (listScroll) {
      Object.defineProperty(listScroll, 'clientHeight', { configurable: true, value: 640 })
    }
    const craftSearch = screen.getByPlaceholderText(CATALOG_COPY.craftingSearchPlaceholder)
    await user.type(craftSearch, 'shield{Enter}')
    await waitFor(() => expect(screen.getByText(/recipes match/i)).toBeInTheDocument(), { timeout: 30_000 })
    const recipeRows = document.querySelectorAll<HTMLButtonElement>('button[class*="craft-row"]')
    expect(recipeRows.length).toBeGreaterThan(0)
    await user.click(recipeRows[0]!)
    expect(screen.getByText(/Price rules/i)).toBeInTheDocument()
  }, 180_000)

  test('catalog filter toggles and overflow selects update query state', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await pickFilterOption(user, CATALOG_COPY.category, /Weapons/i)
    await waitForItemTable()
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.moreFilters }))
    await pickFilterOption(user, CATALOG_COPY.usableCharacter, /Kliff/i)
    await pickFilterOption(user, CATALOG_COPY.dlcFilter, /Base game/i)
    await pickFilterOption(user, CATALOG_COPY.acquisitionStatusFilter, /All/i)
    const bestInSlot = screen.getByRole('checkbox', { name: CATALOG_COPY.bestInSlot })
    if (!bestInSlot.hasAttribute('disabled')) {
      await user.click(bestInSlot)
    }
    expect(screen.getByText(/Showing \d+ of/i)).toBeInTheDocument()
  }, 120_000)

  test('search field clear and select menu keyboard flow on catalog toolbar', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()

    await user.type(catalogSearchInput(), 'axe')
    await waitFor(() => expect(catalogSearchInput()).toHaveValue('axe'), { timeout: 5_000 })
    const clear = screen.getByRole('button', { name: /clear search/i })
    await user.click(clear)
    expect(catalogSearchInput()).toHaveValue('')

    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.category }))
    const listbox = await screen.findByRole('listbox')
    const firstOption = within(listbox).getAllByRole('option')[0]!
    await user.click(firstOption)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
  }, 120_000)
})