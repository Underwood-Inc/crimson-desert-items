import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, test, vi } from 'vitest'
import { DEFAULT_QUERY } from '../../molecules/catalog/queryItems.ts'

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../public/data/crimson-desert-items.sqlite',
)
const sqliteBytes = readFileSync(dbPath)

const postMessage = vi.fn()

vi.mock('@sqlite.org/sqlite-wasm', () => {
  class MockDb {
    pointer = 1
    checkRc() {}
    exec() {
      return []
    }
  }
  return {
    default: async () => ({
      wasm: { allocFromTypedArray: () => 1 },
      oo1: { DB: MockDb },
      capi: {
        sqlite3_deserialize: () => 0,
        SQLITE_DESERIALIZE_FREEONCLOSE: 1,
        SQLITE_DESERIALIZE_READONLY: 2,
      },
    }),
  }
})

vi.mock('./validateSqliteCatalog.ts', () => ({
  assertSqliteCatalogSchema: () => {},
}))

vi.mock('./itemCatalog.ts', async () => {
  const actual = await vi.importActual<typeof import('./itemCatalog.ts')>('./itemCatalog.ts')
  const { openNodeSqlite } = await import('./nodeSqlite.ts')
  const Base = actual.SqliteItemCatalog
  return {
    ...actual,
    SqliteItemCatalog: class extends Base {
      constructor(_client: unknown) {
        super(openNodeSqlite(dbPath))
      }
    },
  }
})

describe('catalogSlice.worker', () => {
  let handler: (event: MessageEvent) => void

  beforeAll(async () => {
    vi.stubGlobal('self', {
      postMessage,
      onmessage: null as ((event: MessageEvent) => void) | null,
    })
    await import('./catalogSlice.worker.ts')
    handler = (self as unknown as { onmessage: (event: MessageEvent) => void }).onmessage
  })

  test('returns worker errors when slice runs before init', async () => {
    postMessage.mockClear()
    await handler({
      data: {
        type: 'slice',
        id: 2,
        facetQuery: DEFAULT_QUERY,
        drill: { category: null, slot: null, itemType: null },
        deferredFacetQuery: DEFAULT_QUERY,
        deferredFacetSearchText: '',
      },
    } as MessageEvent)
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        id: 2,
        message: expect.stringContaining('initialized'),
      }),
    )
  })

  test('loads sqlite bytes and returns a slice listing', async () => {
    postMessage.mockClear()
    await handler({ data: { type: 'init', bytes: sqliteBytes.buffer } } as MessageEvent)
    expect(postMessage).toHaveBeenCalledWith({ type: 'ready' })

    postMessage.mockClear()
    await handler({
      data: {
        type: 'slice',
        id: 7,
        facetQuery: { ...DEFAULT_QUERY, search: 'sword' },
        drill: { category: null, slot: null, itemType: null },
        deferredFacetQuery: DEFAULT_QUERY,
        deferredFacetSearchText: '',
      },
    } as MessageEvent)

    const sliceMessage = postMessage.mock.calls.find((call) => call[0]?.type === 'slice')?.[0]
    expect(sliceMessage?.id).toBe(7)
    expect(sliceMessage?.listing?.level).toBe('items')
    expect(sliceMessage?.listing?.visibleCount).toBeGreaterThan(0)
  }, 120_000)
})