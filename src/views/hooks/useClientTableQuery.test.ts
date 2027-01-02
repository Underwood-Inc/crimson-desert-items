/** @vitest-environment jsdom */
import { act, renderHook } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { useClientTableQuery } from './useClientTableQuery.ts'

type Row = { name: string }

describe('useClientTableQuery', () => {
  test('filters then sorts rows and toggles column sort', () => {
    const rows: Row[] = [{ name: 'Beta' }, { name: 'Alpha' }, { name: 'Alpha-Z' }]
    const { result } = renderHook(() =>
      useClientTableQuery({
        rows,
        columns: [
          {
            key: 'name',
            compare: (left, right, direction) => {
              const sign = direction === 'asc' ? 1 : -1
              return sign * left.name.localeCompare(right.name)
            },
          },
        ],
        defaultSort: { columnKey: 'name', direction: 'asc' },
        searchMatch: (row, query) => row.name.toLowerCase().includes(query),
        initialDirectionForColumn: (columnKey) => (columnKey === 'name' ? 'desc' : 'asc'),
      }),
    )

    expect(result.current.rows.map((row) => row.name)[0]).toBe('Alpha')

    act(() => {
      result.current.setQuery('alpha-z')
    })
    expect(result.current.rows).toHaveLength(1)

    act(() => {
      result.current.onSort('name')
    })
    expect(result.current.sort.columnKey).toBe('name')
    expect(result.current.sort.direction).toBe('desc')
  })

  test('uses ascending default when initialDirectionForColumn is omitted', () => {
    const { result } = renderHook(() =>
      useClientTableQuery({
        rows: [{ name: 'B' }, { name: 'A' }],
        columns: [
          {
            key: 'other',
            compare: (left, right, direction) => {
              const sign = direction === 'asc' ? 1 : -1
              return sign * left.name.localeCompare(right.name)
            },
          },
        ],
        defaultSort: { columnKey: 'name', direction: 'desc' },
        searchMatch: () => true,
      }),
    )
    act(() => {
      result.current.onSort('other')
    })
    expect(result.current.sort.columnKey).toBe('other')
    expect(result.current.sort.direction).toBe('asc')
  })
})