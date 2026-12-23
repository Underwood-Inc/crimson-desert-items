import { useVirtualizer } from '@tanstack/react-virtual'
import { useRef, type ReactNode } from 'react'
import { EmptyState, type EmptyStateProps } from './EmptyState.tsx'
import { PriceCopy } from './Price.tsx'

export interface SortableColumn {
  key: string
  label: string
  optional?: boolean
}

export interface SortableTableRow {
  id: string
  kind: 'group' | 'item'
  groupLabel?: string
  groupCountText?: string
  content?: ReactNode
}

export interface SortableTableProps {
  columns: SortableColumn[]
  sortKey: string
  sortDirection: 'asc' | 'desc'
  onSort: (key: string) => void
  rows: SortableTableRow[]
  emptyState: EmptyStateProps
  footerText: string
  hintText: string
  layoutClassName?: string
  itemRowHeight?: number
  assetBaseUrl?: string
}

function SortButton({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
  className,
  assetBaseUrl,
}: {
  label: string
  sortKey: string
  activeKey: string
  direction: 'asc' | 'desc'
  onSort: (key: string) => void
  className?: string
  assetBaseUrl?: string
}) {
  const active = activeKey === sortKey
  return (
    <button
      type="button"
      className={active ? `sort-header is-active ${className ?? ''}` : `sort-header ${className ?? ''}`}
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onSort(sortKey)}
    >
      <span>{assetBaseUrl ? <PriceCopy text={label} assetBaseUrl={assetBaseUrl} /> : label}</span>
      <span className="sort-indicator" aria-hidden="true">
        {active ? (direction === 'asc' ? '▲' : '▼') : ''}
      </span>
    </button>
  )
}

export function SortableTable({
  columns,
  sortKey,
  sortDirection,
  onSort,
  rows,
  emptyState,
  footerText,
  hintText,
  layoutClassName,
  itemRowHeight = 52,
  assetBaseUrl,
}: SortableTableProps) {
  const parentRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => (rows[index]?.kind === 'group' ? 36 : itemRowHeight),
    overscan: 16,
  })

  return (
    <div className={layoutClassName ? `list-panel ${layoutClassName}` : 'list-panel'}>
      <div className="list-title-bar">{hintText}</div>
      <div className="list-header" role="row">
        <span />
        {columns.map((column) => (
          <SortButton
            key={column.key}
            label={column.label}
            sortKey={column.key}
            activeKey={sortKey}
            direction={sortDirection}
            onSort={onSort}
            className={column.optional ? 'col-optional' : undefined}
            assetBaseUrl={assetBaseUrl}
          />
        ))}
      </div>
      <div ref={parentRef} className="list-scroll" role="list">
        {rows.length === 0 ? (
          <EmptyState {...emptyState} />
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index]
              if (!row) return null
              return (
                <div
                  key={row.id}
                  role="listitem"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {row.kind === 'group' ? (
                    <div className="group-row">
                      <span>{row.groupLabel}</span>
                      <span>{row.groupCountText}</span>
                    </div>
                  ) : (
                    row.content
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div className="list-footer">{footerText}</div>
    </div>
  )
}
