import { describe, expect, test } from 'vitest'
import { currencyUnitMatchesInCopy } from '../molecules/catalog/currencyCopy.ts'
import { formatMetricValue } from '../molecules/catalog/metricFormat.ts'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('catalog detail metrics and names', () => {
  test('metric labels with Silver or Copper in the name are not currency copy', () => {
    for (const metric of catalog.listMetrics()) {
      if (metric.key === 'price') continue
      if (!/\b(silver|copper)\b/i.test(metric.label)) continue
      expect(currencyUnitMatchesInCopy(metric.label)).toEqual([])
    }
  })

  test('silverGainPct metric label is Silver Gain Bonus without currency tokens', () => {
    const metric = catalog.listMetrics().find((entry) => entry.key === 'silverGainPct')
    expect(metric?.label).toBe('Silver Gain Bonus')
    expect(currencyUnitMatchesInCopy(metric!.label)).toEqual([])
  })

  test('Crossroads Necklace stored silver price metrics remain copper-denominated', () => {
    const item = catalog.getItemDetail('crossroads-necklace')
    expect(item?.metrics.price?.base).toBe(8000)
    expect(item?.metrics.price?.max).toBe(49103)
  })

  test('Axe of the Apocalypse Attack metric formats without thousands comma', () => {
    const item = catalog.getItemDetail('axe-of-the-apocalypse')
    const attack = item?.metrics.attack
    expect(attack?.base).toBe(99999)
    expect(formatMetricValue(attack!.base, 'flat')).toBe('99999')
    expect(formatMetricValue(attack!.base, 'flat')).not.toContain(',')
  })

  test('item names containing Silver or Copper are not currency copy', () => {
    const rows = catalog.queryList(DEFAULT_QUERY)
    let checked = 0
    for (const item of rows) {
      if (!/(silver|copper)/i.test(item.name)) continue
      expect(currencyUnitMatchesInCopy(item.name)).toEqual([])
      checked += 1
    }
    expect(checked).toBe(58)
  })
})