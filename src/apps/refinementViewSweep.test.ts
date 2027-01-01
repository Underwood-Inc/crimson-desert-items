import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))

describe('refinement view sweep', () => {
  test('builds refinement views for every item with a refinement table', () => {
    let built = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item || item.refinement.length < 2) continue
      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      expect(view.levels.length).toBeGreaterThan(0)
      built += 1
    }
    expect(built).toBeGreaterThan(400)
  }, 120_000)
})