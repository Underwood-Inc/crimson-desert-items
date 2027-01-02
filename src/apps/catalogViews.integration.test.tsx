/** @vitest-environment jsdom */
import { cleanup, screen, within } from '@testing-library/react'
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
  renderCatalogApp,
  resetCatalogTestStorage,
  stubCatalogBrowserLayout,
  waitForCatalogReady,
} from './catalogIntegrationHarness.tsx'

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
  return Promise.resolve(sharedCatalog)
}

afterEach(() => {
  cleanup()
  resetCatalogTestStorage()
  stubCatalogBrowserLayout()
})

describe('catalog views (integration)', () => {
  test('sortable table exposes usable-on column on abyss gear', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await drillAbyssGearTable(user)
    expect(catalogTableSortButton(/^Usable on$/i)).toBeInTheDocument()
    expect(catalogTableSortButton('Name')).toBeInTheDocument()
  }, 120_000)

  test('category menu lists weapons facet with counts', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await user.click(screen.getByRole('button', { name: CATALOG_COPY.category }))
    const listbox = screen.getByRole('listbox')
    expect(within(listbox).getAllByRole('option').some((o) => /Weapons/.test(o.textContent ?? ''))).toBe(
      true,
    )
    await user.keyboard('{Escape}')
  }, 120_000)

  test('empty search filter shows catalog filters syntax hint', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await user.click(screen.getByText('Search syntax'))
    expect(screen.getByText(/@weapons/i)).toBeInTheDocument()
    expect(catalogSearchInput()).toHaveAttribute('placeholder', CATALOG_COPY.searchPlaceholder)
  }, 120_000)

  test('install prompt button renders when the browser advertises install', async () => {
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
        prompt: async () => 'dismissed' as const,
      },
    })
    subscribers.forEach((listener) => listener())
    await waitForCatalogReady()
    expect(screen.getByRole('button', { name: CATALOG_COPY.installApp })).toBeInTheDocument()
  }, 120_000)

  test('recent search commit shows in search menu', async () => {
    const user = userEvent.setup()
    renderCatalogApp(openTestCatalog)
    await waitForCatalogReady()
    await drillAbyssGearTable(user)
    await user.type(catalogSearchInput(), 'saved-ring-query{Enter}')
    await user.clear(catalogSearchInput())
    await user.click(catalogSearchInput())
    const listbox = await screen.findByRole('listbox')
    expect(within(listbox).getByRole('option', { name: 'saved-ring-query' })).toBeInTheDocument()
  }, 120_000)
})