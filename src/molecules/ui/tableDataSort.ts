export type SortDirection = 'asc' | 'desc'

export interface TableSortState {
  columnKey: string
  direction: SortDirection
}

export interface TableSortColumn<T> {
  key: string
  /** Lower sort keys are tie-breakers after the active column (ascending). */
  compare: (left: T, right: T, direction: SortDirection) => number
}

/** Toggle or switch column; first click on a new column uses `initialDirection`. */
export function nextTableSortState(
  previous: TableSortState,
  columnKey: string,
  initialDirection: SortDirection = 'asc',
): TableSortState {
  if (previous.columnKey === columnKey) {
    return { columnKey, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
  }
  return { columnKey, direction: initialDirection }
}

export function sortTableRows<T>(
  rows: readonly T[],
  sort: TableSortState,
  columns: readonly TableSortColumn<T>[],
  tieBreakers: readonly TableSortColumn<T>[] = [],
): T[] {
  const active = columns.find((column) => column.key === sort.columnKey) ?? tieBreakers.find((c) => c.key === sort.columnKey)
  if (!active) return [...rows]
  const secondary = [
    ...columns.filter((column) => column.key !== sort.columnKey),
    ...tieBreakers.filter((column) => column.key !== sort.columnKey),
  ]
  const copy = [...rows]
  copy.sort((left, right) => {
    const primary = active.compare(left, right, sort.direction)
    if (primary !== 0) return primary
    for (const column of secondary) {
      const delta = column.compare(left, right, 'asc')
      if (delta !== 0) return delta
    }
    return 0
  })
  return copy
}

export function filterTableRows<T>(rows: readonly T[], query: string, matches: (row: T, normalizedQuery: string) => boolean): T[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return [...rows]
  return rows.filter((row) => matches(row, normalized))
}