import { describe, expect, test } from 'vitest'
import {
  compareFoodTrustNames,
  compareFoodTrustPoints,
  foodTrustRowMatchesSearch,
  parseFoodTrustRows,
  type FoodTrustRow,
} from '../molecules/catalog/foodTrustPresentation.ts'
import { filterTableRows, nextTableSortState, sortTableRows, type TableSortColumn } from '../molecules/ui/tableDataSort.ts'

const columns: TableSortColumn<FoodTrustRow>[] = [
  { key: 'item', compare: compareFoodTrustNames },
  { key: 'points', compare: compareFoodTrustPoints },
]

describe('table row sort and filter', () => {
  test('parseFoodTrustRows reads numeric points and unknown suffixes', () => {
    expect(parseFoodTrustRows(['Ricefish', '+40', 'Mystery', '???'])).toEqual([
      { name: 'Ricefish', points: 40, pointsLabel: '+40' },
      { name: 'Mystery', points: null, pointsLabel: '???' },
    ])
  })

  test('default points sort is highest first with name tie-break', () => {
    const rows = parseFoodTrustRows(['Alpha', '+10', 'Beta', '+40', 'Gamma', '+40'])
    const sorted = sortTableRows(rows, { columnKey: 'points', direction: 'desc' }, columns)
    expect(sorted.map((row) => row.name)).toEqual(['Beta', 'Gamma', 'Alpha'])
  })

  test('unknown points sort last regardless of direction', () => {
    const rows = parseFoodTrustRows(['Known', '+5', 'Unknown', '???', 'High', '+99'])
    const desc = sortTableRows(rows, { columnKey: 'points', direction: 'desc' }, columns)
    expect(desc.map((row) => row.name)).toEqual(['High', 'Known', 'Unknown'])
    const asc = sortTableRows(rows, { columnKey: 'points', direction: 'asc' }, columns)
    expect(asc.at(-1)?.name).toBe('Unknown')
  })

  test('item column sort toggles via nextTableSortState', () => {
    expect(nextTableSortState({ columnKey: 'item', direction: 'asc' }, 'item')).toEqual({
      columnKey: 'item',
      direction: 'desc',
    })
    expect(nextTableSortState({ columnKey: 'points', direction: 'desc' }, 'item', 'asc')).toEqual({
      columnKey: 'item',
      direction: 'asc',
    })
  })

  test('name sort is alphabetical with numeric tie-break on points', () => {
    const rows = parseFoodTrustRows(['Zeta', '+1', 'Alpha', '+2', 'Beta', '+9'])
    const sorted = sortTableRows(rows, { columnKey: 'item', direction: 'asc' }, columns)
    expect(sorted.map((row) => row.name)).toEqual(['Alpha', 'Beta', 'Zeta'])
  })

  test('search filter matches item names case-insensitively', () => {
    const rows = parseFoodTrustRows(['Dragonfly', '+35', 'Ricefish', '+40'])
    const filtered = filterTableRows(rows, 'rice', foodTrustRowMatchesSearch)
    expect(filtered).toHaveLength(1)
    expect(filtered[0]?.name).toBe('Ricefish')
  })
})