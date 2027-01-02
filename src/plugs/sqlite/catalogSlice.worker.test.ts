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
const engine = vi.hoisted(() => ({ pointer: 1, extraColumns: {} as Record<string, unknown> }))

// The WASM engine is replaced with node:sqlite so the worker's own SQL client runs real queries.
vi.mock('@sqlite.org/sqlite-wasm', async () => {
  const { openNodeSqlite } = await import('./nodeSqlite.ts')
  const client = openNodeSqlite(dbPath)
  class NodeBackedDb {
    pointer = engine.pointer
    checkRc() {}
    exec({ sql, bind }: { sql: string; bind: never[] }) {
      return client.all<Record<string, unknown>>(sql, bind).map((row) => ({ ...row, ...engine.extraColumns }))
    }
  }
  return {
    default: async () => ({
      wasm: { allocFromTypedArray: () => 1 },
      oo1: { DB: NodeBackedDb },
      capi: {
        sqlite3_deserialize: () => 0,
        SQLITE_DESERIALIZE_FREEONCLOSE: 1,
        SQLITE_DESERIALIZE_READONLY: 2,
      },
    }),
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

  test('reports an unusable database handle', async () => {
    engine.pointer = 0
    postMessage.mockClear()
    await handler({ data: { type: 'init', bytes: sqliteBytes.buffer } } as MessageEvent)
    expect(postMessage).toHaveBeenCalledWith({
      type: 'error',
      id: undefined,
      message: 'SQLite database pointer is unavailable.',
    })
    engine.pointer = 1
  })

  test('normalizes unusual column values from the engine', async () => {
    engine.extraColumns = { flag: true, off: false, missing: undefined, odd: { toString: () => 'odd' } }
    postMessage.mockClear()
    await handler({ data: { type: 'init', bytes: sqliteBytes.buffer } } as MessageEvent)
    expect(postMessage).toHaveBeenCalledWith({ type: 'ready' })
    engine.extraColumns = {}
  }, 120_000)

  test('ignores unknown message types', async () => {
    postMessage.mockClear()
    await handler({ data: { type: 'noop' } } as unknown as MessageEvent)
    expect(postMessage).not.toHaveBeenCalled()
  })
})
