/** @vitest-environment jsdom */
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { useCatalogSession } from '../organisms/useCatalogSession.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

vi.mock('../plugs/sqlite/catalogSliceWorkerClient.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../plugs/sqlite/catalogSliceWorkerClient.ts')>()
  return {
    ...actual,
    catalogSliceWorkerEnabled: () => true,
    computeCatalogSlice: (input: Parameters<typeof actual.computeCatalogSlice>[0]) =>
      Promise.resolve(actual.computeCatalogSliceSync(input)),
  }
})

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

const installPrompt = {
  canPrompt: () => false,
  subscribe: () => () => {},
  prompt: async () => {},
}

describe('useCatalogSession worker slice', () => {
  test('lists items when worker routing is enabled', async () => {
    const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
    const { result } = renderHook(() => useCatalogSession(async () => catalog, installPrompt))
    await waitFor(() => expect(result.current.listing).not.toBeNull(), { timeout: 30_000 })
    expect(result.current.listing?.groups.length ?? 0).toBeGreaterThan(0)
  }, 60_000)
})