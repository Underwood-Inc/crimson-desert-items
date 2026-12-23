import { describe, expect, it } from 'vitest'
import { DEFAULT_QUERY } from '../data/queryItems.ts'
import { ItemCatalog } from './itemCatalog.ts'
import { openNodeSqlite } from './nodeSqlite.ts'
import { compileFtsQuery } from './searchSql.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url)
  .pathname

const catalog = new ItemCatalog(openNodeSqlite(dbPath))

describe('SQLite item catalog', () => {
  it('opens the real database with 7534 items and 66 metrics', () => {
    expect(catalog.getMeta()).toEqual({ schemaVersion: '1.0.0', itemCount: 7534 })
    expect(catalog.listMetrics()).toHaveLength(66)
    expect(catalog.queryList(DEFAULT_QUERY)).toHaveLength(7534)
  })

  it('filters by category, character, DLC, and quest reward in SQL', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      category: 'weapons',
      character: 'Damiane',
      dlc: 'base',
      quest: 'quest',
    })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.category === 'weapons')).toBe(true)
    expect(rows.every((row) => row.usableBy.length === 0 || row.usableBy.includes('Damiane'))).toBe(
      true,
    )
    expect(rows.every((row) => !row.isDlc && row.isQuestReward)).toBe(true)
  })

  it('sorts by any metric using max refined values', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      metricKey: 'attack',
      sortKey: 'attack',
      sortDirection: 'desc',
      valueSource: 'max',
    })
    const valued = rows.filter((row) => row.metricMax != null)
    expect(valued.length).toBeGreaterThan(10)
    for (let index = 1; index < valued.length; index += 1) {
      const previous = valued[index - 1]?.metricMax ?? 0
      const current = valued[index]?.metricMax ?? 0
      expect(previous).toBeGreaterThanOrEqual(current)
    }
    expect(rows.at(-1)?.metricMax).toBeNull()
  })

  it('ranks best-in-slot items for the chosen metric', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      metricKey: 'criticalRate',
      bestInSlot: true,
      groupBySlot: false,
      valueSource: 'max',
    })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.metricMax != null)).toBe(true)
    expect((rows[0]?.metricMax ?? 0) >= (rows[1]?.metricMax ?? 0)).toBe(true)
  })

  it('drives item_search with parser phrases, AND, OR, and prefixes', () => {
    expect(compileFtsQuery('"Bekker Axe"')).toBe('"bekker axe"')
    expect(compileFtsQuery('bek*')).toBe('bek*')
    expect(compileFtsQuery('axe | sword')).toBe('("axe" OR "sword")')

    const exact = catalog.queryList({ ...DEFAULT_QUERY, search: '"Bekker Axe"' })
    expect(exact.some((row) => row.id === 'bekker-axe')).toBe(true)

    const prefix = catalog.queryList({ ...DEFAULT_QUERY, search: 'bek*' })
    expect(prefix.some((row) => row.name.startsWith('Bekker'))).toBe(true)

    const either = catalog.queryList({ ...DEFAULT_QUERY, search: 'bekker-axe | bekker-bow' })
    expect(either.some((row) => row.id === 'bekker-axe')).toBe(true)
    expect(either.some((row) => row.id === 'bekker-bow')).toBe(true)

    const recipe = catalog.queryList({ ...DEFAULT_QUERY, search: 'iron ore' })
    expect(recipe.some((row) => row.id === 'bekker-axe')).toBe(true)
  })

  it('loads tooltip details from related SQLite tables', () => {
    const item = catalog.getItemDetail('bekker-axe')
    expect(item?.name).toBe('Bekker Axe')
    expect(item?.icon).toMatch(/^icons\/.+\.webp$/)
    expect(item?.metrics.attack?.max).toBeGreaterThan(0)
    expect(item?.refinement.length).toBeGreaterThan(1)
    expect(item?.acquisition.length).toBeGreaterThan(0)
  })
})
