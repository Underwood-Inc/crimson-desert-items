import { useVirtualizer } from '@tanstack/react-virtual'
import { cls } from '../cls.ts'
import catalogStyles from '../containers/CatalogTable.module.scss'
import listStyles from './ListPanel.module.scss'
import { useRef, type CSSProperties, type ReactNode } from 'react'
import { EmptyState, type EmptyStateProps } from './EmptyState.tsx'
import { ResizableTableHeaderCell } from './ResizableTableHeaderCell.tsx'
import { SortColumnHeader } from './SortColumnHeader.tsx'
import {
  CATALOG_GRID_GAP_PX,
  CATALOG_ICON_COLUMN_PX,
  CATALOG_ROW_PADDING_X_PX,
  catalogTableLayoutKey,
  catalogTableResizeSpecs,
} from '../../molecules/ui/tableColumnPresets.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { useResizableColumns } from '../hooks/useResizableColumns.ts'
export interface SortableColumn {
  key: string
  label: string
  optional?: boolean
}

export interface VirtualCatalogRow {
  id: string
  kind: 'group' | 'item'
  groupLabel?: string
  groupCountText?: string
}

export interface SortableTableProps<TRow extends VirtualCatalogRow> {
  columns: SortableColumn[]
  sortKey: string
  sortDirection: 'asc' | 'desc'
  onSort: (key: string) => void
  rows: TRow[]
  renderItemRow: (row: TRow) => ReactNode
  emptyState: EmptyStateProps
  footerText: string
  hintText: string
  layoutClassName?: string
  itemRowHeight?: number
  showAcquisition?: boolean
  showUsableOn?: boolean
  metricSortKey?: string
  metricLabel?: string
}

export function SortableTable<TRow extends VirtualCatalogRow>({
  columns,
  sortKey,
  sortDirection,
  onSort,
  rows,
  renderItemRow,
  emptyState,
  footerText,
  hintText,
  layoutClassName,
  itemRowHeight = 52,
  showAcquisition = false,
  showUsableOn = false,
  metricSortKey = 'metric',
  metricLabel = 'Metric',
}: SortableTableProps<TRow>) {
  const narrowViewport = useMediaQuery('(max-width: 1100px)')
  const visibleColumns =
    narrowViewport && !showAcquisition
      ? columns.filter((column) => !column.optional)
      : columns
  const resizeSpecs = catalogTableResizeSpecs({
    metricKey: metricSortKey,
    metricLabel,
    showAcquisition,
    showUsableOn,
    narrowViewport,
  })
  const layoutKey = catalogTableLayoutKey({ showAcquisition, showUsableOn, narrowViewport })
  const { gridTemplateColumns, tableMinWidthPx, resizeHandleProps } = useResizableColumns({
    tableId: 'catalog-results',
    layoutKey,
    columns: resizeSpecs,
    leadingFixedPx: CATALOG_ICON_COLUMN_PX,
    gapPx: CATALOG_GRID_GAP_PX,
    horizontalPaddingPx: CATALOG_ROW_PADDING_X_PX,
  })

  const panelStyle = {
    '--resizable-grid-columns': gridTemplateColumns,
    '--resizable-table-min-width': `${tableMinWidthPx}px`,
  } as CSSProperties

  const parentRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => (rows[index]?.kind === 'group' ? 36 : itemRowHeight),
    overscan: 16,
  })

  return (
    <div
      className={cls(
        listStyles,
        'list-panel',
        'list-panel--fill',
        'list-panel--under-drill',
        'is-resizable-columns',
        layoutClassName,
      )}
      style={panelStyle}
    >
      <div className={cls(listStyles, 'list-title-bar')}>{hintText}</div>
      <div className={cls(listStyles, 'list-header')} role="row">
        <span aria-hidden="true" />
        {visibleColumns.map((column, index) => (
          <ResizableTableHeaderCell
            key={column.key}
            className={column.optional ? cls(catalogStyles, 'col-optional') : undefined}
            resizeHandle={resizeHandleProps(index)}
          >
            <SortColumnHeader
              label={column.label}
              sortKey={column.key}
              activeKey={sortKey}
              direction={sortDirection}
              onSort={onSort}
              className={column.optional ? cls(catalogStyles, 'col-optional') : undefined}
            />
          </ResizableTableHeaderCell>
        ))}
      </div>
      <div ref={parentRef} className={cls(listStyles, 'list-scroll')} role="list">
        {rows.length === 0 ? (
          <EmptyState {...emptyState} />
        ) : (
          <div
            className={cls(listStyles, 'list-virtual-body')}
            style={{ height: virtualizer.getTotalSize(), position: 'relative' }}
          >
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
                    <div className={cls(listStyles, 'group-row')}>
                      <span>{row.groupLabel}</span>
                      <span>{row.groupCountText}</span>
                    </div>
                  ) : (
                    renderItemRow(row)
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div className={cls(listStyles, 'list-footer')}>
        <span>{footerText}</span>
        <span className={cls(listStyles, 'list-footer-hint')}>{hintText}</span>
      </div>
    </div>
  )
}
