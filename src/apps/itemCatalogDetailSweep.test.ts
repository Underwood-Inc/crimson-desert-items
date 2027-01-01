import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('item catalog detail sweep', () => {
  test('loads full item records for every list row', () => {
    let loaded = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      expect(item?.id).toBe(row.id)
      if (!item) continue
      item.sections.length
      item.refinement.length
      item.acquisition.length
      item.refinementAlternatives.length
      item.vendorLines.length
      item.questLines.length
      Object.keys(item.metrics).length
      loaded += 1
    }
    expect(loaded).toBe(7882)
  }, 180_000)
})