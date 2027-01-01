/** @vitest-environment jsdom */
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  catalogSearchInput,
  catalogTableSortButton,
  drillAbyssGearTable,
  ensureCatalogListViewport,
  pickFilterOption,
  renderCatalogApp,
  resetCatalogTestStorage,
  SORCERERS_STAFF_ID,
  stubCatalogBrowserLayout,
  waitForCatalogReady,
  waitForItemTable,
} from './catalogIntegrationHarness.tsx'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return { ...actual, catalogSliceWorkerEnabled: () => false }
})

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
  return sharedCatalog
}

afterEach(() => {
  cleanup()
  resetCatalogTestStorage()
})

describe('catalog user flows (integration)', () => {
  test('group drill opens abyss gear item table', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()
    await drillAbyssGearTable(user)
    expect(screen.getByText(/Showing 209 of/i)).toBeInTheDocument()
  }, 120_000)

  test('item details hash opens full page and Back returns to catalog', async () => {
    window.location.hash = `#item=${encodeURIComponent(SORCERERS_STAFF_ID)}`
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()

    await waitFor(
      () => expect(screen.getByRole('button', { name: /Back to catalog/i })).toBeInTheDocument(),
      { timeout: 60_000 },
    )
    expect(screen.getByRole('heading', { name: /Sorcerer's Staff/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Back to catalog/i }))
    await waitFor(() => expect(screen.getByPlaceholderText('Search items...')).toBeInTheDocument())
    expect(window.location.hash).not.toMatch(/^#item=/)
  }, 120_000)

  test('crafting helper opens board and returns to catalog', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()

    await user.click(screen.getByRole('button', { name: 'Crafting helper' }))
    expect(screen.getByPlaceholderText('Search craftable recipes…')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    expect(screen.getByRole('button', { name: 'Crafting helper' })).toBeInTheDocument()
  }, 120_000)

  test('debounced search narrows drilled abyss gear results', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()
    await drillAbyssGearTable(user)

  await user.type(catalogSearchInput(), 'ring')
  await waitFor(
    () => expect(screen.getByText(/Showing \d+ of/i).textContent).not.toMatch(/Showing 209 of/),
    { timeout: 15_000 },
  )
  }, 120_000)

  test('search field applies @weapons facet suggestion', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()
    await user.type(catalogSearchInput(), '@weap')
    const listbox = await screen.findByRole('listbox')
    await user.click(within(listbox).getAllByRole('option')[0]!)
    await waitForItemTable()
    expect(screen.getByRole('button', { name: 'Slot' })).toBeInTheDocument()
  }, 120_000)

  test('toolbar more filters reveals subcategory select', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.moreFilters }))
    expect(screen.getByRole('button', { name: CATALOG_COPY.subcategory })).toBeInTheDocument()
  }, 120_000)

  test('category dropdown and name sort on weapons table', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.category }))
    const listbox = screen.getByRole('listbox')
    const weapons = within(listbox)
      .getAllByRole('option')
      .find((entry) => /Weapons/i.test(entry.textContent ?? ''))
    expect(weapons).toBeTruthy()
    await user.click(weapons!)
    await waitForItemTable()
    ensureCatalogListViewport()
    expect(screen.getByText(/Showing 53\d of/i)).toBeInTheDocument()
    await user.click(catalogTableSortButton('Name'))
    await waitFor(() => expect(screen.getByText(/Showing 53\d of/i)).toBeInTheDocument())
  }, 120_000)

  test('abyss usable on filter shows seven ranged weapons', async () => {
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()
    await drillAbyssGearTable(user)
    await pickFilterOption(user, CATALOG_COPY.usableOnEquipment, /Ranged Weapons/i)
    await waitFor(() => expect(screen.getByText(/Showing 7 of/i)).toBeInTheDocument())
  }, 120_000)

  test('mobile layout exposes filter side sheet', async () => {
    stubCatalogBrowserLayout({ mobile: true })
    const user = userEvent.setup()
    renderCatalogApp(async () => openTestCatalog())
    await waitForCatalogReady()

    await user.click(screen.getByRole('button', { name: 'Search & filters' }))
    const dialog = await screen.findByRole('dialog')
    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close' })
    await user.click(closeButtons[closeButtons.length - 1]!)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }, 120_000)
})