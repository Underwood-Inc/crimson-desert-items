import { useMemo, useState } from 'react'
import {
  filterTableRows,
  nextTableSortState,
  sortTableRows,
  type SortDirection,
  type TableSortColumn,
  type TableSortState,
} from '../../molecules/ui/tableDataSort.ts'

export function useClientTableQuery<T>({
  rows,
  columns,
  defaultSort,
  searchMatch,
  initialDirectionForColumn,
}: {
  rows: readonly T[]
  columns: readonly TableSortColumn<T>[]
  defaultSort: TableSortState
  searchMatch: (row: T, normalizedQuery: string) => boolean
  initialDirectionForColumn?: (columnKey: string) => SortDirection
}) {
  const [sort, setSort] = useState<TableSortState>(defaultSort)
  const [query, setQuery] = useState('')

  const onSort = (columnKey: string) => {
    const initial =
      initialDirectionForColumn?.(columnKey) ??
      (columnKey === defaultSort.columnKey ? defaultSort.direction : 'asc')
    setSort((previous) => nextTableSortState(previous, columnKey, initial))
  }

  const visibleRows = useMemo(() => {
    const filtered = filterTableRows(rows, query, searchMatch)
    return sortTableRows(filtered, sort, columns)
  }, [columns, query, rows, searchMatch, sort])

  return { sort, onSort, query, setQuery, rows: visibleRows }
}