/** @vitest-environment jsdom */
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useCatalogSession } from '../organisms/useCatalogSession.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return {
    ...actual,
    catalogSliceWorkerEnabled: () => false,
  }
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

function openSqliteCatalog() {
  return new SqliteItemCatalog(openNodeSqlite(dbPath))
}

describe('useCatalogSession', () => {
  afterEach(() => {
    window.location.hash = ''
    window.history.replaceState(null, '', '/')
  })

  test('loads catalog listing and applies debounced search', async () => {
    const catalog = openSqliteCatalog()
    const { result } = renderHook(() =>
      useCatalogSession(async () => catalog, installPrompt),
    )

    await waitFor(() => expect(result.current.bootstrap).not.toBeNull(), { timeout: 30_000 })
    await waitFor(() => expect(result.current.listing).not.toBeNull(), { timeout: 30_000 })

    result.current.applySearch('sword')
    await waitFor(() => expect(result.current.query.search).toBe('sword'), { timeout: 10_000 })
    await waitFor(
      () => expect(result.current.listing?.rows.length ?? 0).toBeGreaterThan(0),
      { timeout: 30_000 },
    )
    expect(result.current.listing?.visibleCount).toBeLessThan(7_882)
  })

  test('surfaces open failures and clears filters', async () => {
    const { result } = renderHook(() =>
      useCatalogSession(async () => {
        throw new Error('db missing')
      }, installPrompt),
    )
    await waitFor(() => expect(result.current.error).toBe('db missing'))
    act(() => {
      result.current.clearFilters()
    })
    expect(result.current.query.search).toBe('')
  })

  test('opens and closes item detail navigation', async () => {
    const catalog = openSqliteCatalog()
    const pushState = vi.spyOn(window.history, 'pushState')
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const { result } = renderHook(() => useCatalogSession(async () => catalog, installPrompt))
    await waitFor(() => expect(result.current.bootstrap).not.toBeNull(), { timeout: 30_000 })

    act(() => {
      result.current.openDetailItem('bekker-axe')
    })
    expect(result.current.detailItemId).toBe('bekker-axe')
    expect(pushState).toHaveBeenCalled()

    act(() => {
      result.current.closeDetailItem()
    })
    expect(back).toHaveBeenCalled()
    back.mockRestore()
    pushState.mockRestore()
  })

  test('sorts, drills, and toggles crafting helper state', async () => {
    const catalog = openSqliteCatalog()
    const { result } = renderHook(() => useCatalogSession(async () => catalog, installPrompt))
    await waitFor(() => expect(result.current.listing).not.toBeNull(), { timeout: 30_000 })

    act(() => {
      result.current.sortBy('name')
      result.current.setDrill({ category: 'weapons', slot: null, itemType: null })
      result.current.setCraftingOpen(true)
    })
    expect(result.current.craftingOpen).toBe(true)
    expect(result.current.query.sortKey).toBe('name')
    act(() => {
      result.current.setCraftingOpen(false)
    })
    expect(result.current.craftingOpen).toBe(false)
  })
})