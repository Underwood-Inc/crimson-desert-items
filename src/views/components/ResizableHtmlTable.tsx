import type { CSSProperties, ReactNode, RefObject } from 'react'
import { cls, joinClasses } from '../cls.ts'
import styles from './ResizableHtmlTable.module.scss'
import type { ColumnResizeSpec } from '../../molecules/ui/columnResize.ts'
import { useResizableColumns, type ResizableColumnsResult } from '../hooks/useResizableColumns.ts'
import { ColumnResizeHandle } from './ColumnResizeHandle.tsx'

export interface ResizableHtmlTableProps {
  tableId: string
  layoutKey: string
  className: string
  columns: ColumnResizeSpec[]
  horizontalPaddingPx?: number
  scrollClassName?: string
  /** Optional controls rendered above the horizontal scrollport (search fields, hints). */
  leadingSlot?: ReactNode
  bodyScrollRef?: RefObject<HTMLDivElement | null>
  stickyHeader?: boolean
  renderHead: (ctx: {
    resizeHandleProps: ResizableColumnsResult['resizeHandleProps']
  }) => ReactNode
  renderBody: () => ReactNode
}

export function ResizableHtmlTable({
  tableId,
  layoutKey,
  className,
  columns,
  horizontalPaddingPx = 0,
  scrollClassName,
  leadingSlot,
  bodyScrollRef,
  stickyHeader = false,
  renderHead,
  renderBody,
}: ResizableHtmlTableProps) {
  const { resizeHandleProps, resizableTableStyle, resizableColGroup } = useResizableColumns({
    tableId,
    layoutKey,
    columns,
    leadingFixedPx: 0,
    horizontalPaddingPx,
  })

  const tableStyle: CSSProperties = {
    ...resizableTableStyle,
    tableLayout: 'fixed',
  }

  const scrollClass = joinClasses(
    scrollClassName ?? cls(styles, 'resizable-table-scroll'),
    stickyHeader ? cls(styles, 'resizable-table-scroll--sticky-head') : null,
  )

  return (
    <div className={cls(styles, 'resizable-table-root')}>
      {leadingSlot}
      <div className={scrollClass} ref={bodyScrollRef}>
        <table className={[className, cls(styles, 'is-resizable-columns')].filter(Boolean).join(' ')} style={tableStyle}>
          <colgroup>
            {resizableColGroup.map((col) => (
              <col key={col.key} style={{ width: `${col.widthPx}px` }} />
            ))}
          </colgroup>
          <thead>{renderHead({ resizeHandleProps })}</thead>
          <tbody>{renderBody()}</tbody>
        </table>
      </div>
    </div>
  )
}

export function ResizableHtmlTh({
  className,
  resizeHandle,
  children,
}: {
  className?: string
  resizeHandle: Omit<import('./ColumnResizeHandle.tsx').ColumnResizeHandleProps, 'columnLabel'> & {
    columnLabel: string
  }
  children: ReactNode
}) {
  return (
    <th className={joinClasses(cls(styles, 'resizable-header-cell'), className)}>
      {children}
      <ColumnResizeHandle {...resizeHandle} />
    </th>
  )
}