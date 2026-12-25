import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

describe('catalog taxonomy integrity', () => {
  test('matches committed enumeration snapshot for categories and fish', () => {
    const snapshot = JSON.parse(
      readFileSync(
        new URL('../../data/taxonomy/catalog-enumeration.json', import.meta.url),
        'utf8',
      ),
    )
    expect(snapshot.itemTotal).toBe(7882)
    expect(snapshot.materialsCategoryExists).toBe(true)
    expect(snapshot.metricsDefined).toBe(69)
    expect(snapshot.mountCombatHealthMetricRows).toBe(83)
    expect(snapshot.fish.dbFishSubcategoryCount).toBe(105)
    expect(snapshot.fish.missingFromDb).toEqual([])
    const categoryKeys = snapshot.categories.map((row: { key: string }) => row.key).sort()
    expect(categoryKeys).toEqual(catalog.listCategories().slice().sort())
  })

  test('preserves Magic Scythe icon and item_metrics row count', () => {
    const item = catalog.getItemDetail('magic-scythe')
    expect(item?.icon).toBe('icons/c13b9d84c086.webp')
    const db = openNodeSqlite(dbPath)
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM item_metrics')?.n).toBe(6015)
    expect(catalog.listMetrics()).toHaveLength(69)
  })

  test('category table counts match items table', () => {
    const db = openNodeSqlite(dbPath)
    const rows = db.all<{ key: string; item_count: number }>('SELECT key, item_count FROM categories')
    for (const row of rows) {
      const actual = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE category = ?', [
        row.key,
      ])?.n
      expect(actual).toBe(row.item_count)
    }
  })
})