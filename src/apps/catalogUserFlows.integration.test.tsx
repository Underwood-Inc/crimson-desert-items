/** @vitest-environment jsdom */
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  renderCatalogApp,
  SORCERERS_STAFF_ID,
  stubCatalogBrowserLayout,
} from './catalogIntegrationHarness.tsx'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return { ...actual, catalogSliceWorkerEnabled: () => false }
})

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

beforeAll(() => {
  stubCatalogBrowserLayout()
})

function openTestCatalog() {
  return new SqliteItemCatalog(openNodeSqlite(dbPath))
}

afterEach(() => {
  cleanup()
  window.location.hash = ''
  window.history.replaceState({}, '', '/')
})

async function waitForCatalogReady() {
  await waitFor(
    () => expect(screen.getByRole('button', { name: 'Crafting helper' })).toBeEnabled(),
    { timeout: 60_000 },
  )
}

describe('catalog user flows (integration)', () => {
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
    expect(screen.getByRole('button', { name: 'Back to catalog' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    expect(screen.getByRole('button', { name: 'Crafting helper' })).toBeInTheDocument()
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