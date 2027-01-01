import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  acquisitionLines,
  stripCommentary,
  withUnconfirmedSpot,
} from '../molecules/catalog/acquisitionText.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('acquisition catalog sweep', () => {
  test('formats acquisition lines for items with stored acquisition data', () => {
    let formatted = 0
    const types = new Set<string>()

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item || item.acquisition.length === 0) continue
      for (const entry of item.acquisition) {
        types.add(entry.type)
        const lines = acquisitionLines(entry)
        expect(lines.length).toBeGreaterThan(0)
        for (const line of lines) {
          stripCommentary(line)
          withUnconfirmedSpot(line)
        }
        formatted += 1
      }
    }

    expect(formatted).toBeGreaterThan(1_000)
    expect(types.size).toBeGreaterThan(4)
  }, 120_000)
})