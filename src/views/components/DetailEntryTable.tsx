import { useId, useState } from 'react'
import type { SortDirection } from '../../molecules/ui/tableDataSort.ts'
import type { TableSortColumn, TableSortState } from '../../molecules/ui/tableDataSort.ts'
import { cls, joinClasses } from '../cls.ts'
import { useClientTableQuery } from '../hooks/useClientTableQuery.ts'
import styles from './DetailEntryTable.module.scss'
import { SearchHighlightedText } from './SearchHighlightedText.tsx'
import { SortColumnHeader } from './SortColumnHeader.tsx'
import { TableSearchField } from './TableSearchField.tsx'

export interface DetailEntryTableColumn {
  id: string
  label: string
  align?: 'left' | 'right'
}

export interface DetailEntryTableClientQuery {
  defaultSort: TableSortState
  columns: TableSortColumn<string[]>[]
  searchMatch: (row: string[], normalizedQuery: string) => boolean
  initialDirectionForColumn?: (columnKey: string) => SortDirection
  searchPlaceholder?: string
}

export interface DetailEntryTableProps {
  intro?: string | null
  columns: DetailEntryTableColumn[]
  rows: string[][]
  initialVisibleCount?: number
  expandAllLabel?: (hiddenCount: number, total: number) => string
  collapseLabel?: string
  /** Opt-in sort + search over string rows (e.g. structured detail tables). */
  clientQuery?: DetailEntryTableClientQuery
}

const DEFAULT_INITIAL_VISIBLE = 12

export function DetailEntryTable({
  intro,
  columns,
  rows,
  initialVisibleCount = DEFAULT_INITIAL_VISIBLE,
  expandAllLabel,
  collapseLabel = 'Show fewer',
  clientQuery,
}: DetailEntryTableProps) {
  const tableId = useId()
  const [showAll, setShowAll] = useState(false)
  const queried = useClientTableQuery({
    rows,
    columns: clientQuery?.columns ?? [],
    defaultSort: clientQuery?.defaultSort ?? { columnKey: '', direction: 'asc' },
    searchMatch: clientQuery?.searchMatch ?? (() => true),
    initialDirectionForColumn: clientQuery?.initialDirectionForColumn,
  })
  const sortedRows = clientQuery ? queried.rows : rows
  const needsDisclosure = !clientQuery && sortedRows.length > initialVisibleCount
  const visibleRows = clientQuery
    ? sortedRows
    : showAll || !needsDisclosure
      ? sortedRows
      : sortedRows.slice(0, initialVisibleCount)
  const hiddenCount = sortedRows.length - initialVisibleCount

  return (
    <div className={cls(styles, 'detail-entry-table')}>
      {intro ? (
        <p className={cls(styles, 'detail-entry-table__intro')}>
          <SearchHighlightedText text={intro} />
        </p>
      ) : null}
      {clientQuery ? (
        <TableSearchField
          value={queried.query}
          onChange={queried.setQuery}
          placeholder={clientQuery.searchPlaceholder}
        />
      ) : null}
      <div className={cls(styles, 'detail-entry-table__scroll')}>
        <table className={cls(styles, 'detail-entry-table__table')} aria-labelledby={intro ? undefined : tableId}>
          <caption className={cls(styles, 'detail-entry-table__sr-only')} id={tableId}>
            {columns.map((column) => column.label).join(', ')}
          </caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={joinClasses(
                    cls(styles, 'detail-entry-table__th'),
                    column.align === 'right' ? cls(styles, 'detail-entry-table__th--align-right') : null,
                  )}
                >
                  {clientQuery ? (
                    <SortColumnHeader
                      label={column.label}
                      sortKey={column.id}
                      activeKey={queried.sort.columnKey}
                      direction={queried.sort.direction}
                      onSort={queried.onSort}
                    />
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((cells, rowIndex) => (
              <tr className={cls(styles, 'detail-entry-table__row')} key={`${cells.join('|')}-${rowIndex}`}>
                {columns.map((column, columnIndex) => {
                  const cell = cells[columnIndex] ?? ''
                  const isChanceColumn = column.id === 'chance' || column.align === 'right'
                  return (
                    <td
                      key={column.id}
                      className={joinClasses(
                        cls(styles, 'detail-entry-table__td'),
                        columnIndex === 0 ? cls(styles, 'detail-entry-table__td--primary') : null,
                        columnIndex === 1 ? cls(styles, 'detail-entry-table__td--secondary') : null,
                        column.align === 'right' ? cls(styles, 'detail-entry-table__td--align-right') : null,
                      )}
                    >
                      {isChanceColumn && cell ? (
                        <span className={cls(styles, 'detail-entry-table__chance-badge')}>
                          <SearchHighlightedText text={cell} />
                        </span>
                      ) : (
                        <SearchHighlightedText text={cell} />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {needsDisclosure ? (
        <button
          type="button"
          className={cls(styles, 'detail-entry-table__disclosure')}
          onClick={() => setShowAll((value) => !value)}
          aria-expanded={showAll}
        >
          {showAll
            ? collapseLabel
            : (expandAllLabel?.(hiddenCount, rows.length) ??
              `Show all ${rows.length} entries (${hiddenCount} more)`)}
        </button>
      ) : null}
    </div>
  )
}