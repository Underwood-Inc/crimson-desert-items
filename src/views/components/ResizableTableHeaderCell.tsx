import type { ReactNode } from 'react'
import { cls, joinClasses } from '../cls.ts'
import listStyles from './ListPanel.module.scss'
import { ColumnResizeHandle, type ColumnResizeHandleProps } from './ColumnResizeHandle.tsx'

export interface ResizableTableHeaderCellProps {
  children: ReactNode
  className?: string
  resizeHandle: ColumnResizeHandleProps
}

export function ResizableTableHeaderCell({
  children,
  className,
  resizeHandle,
}: ResizableTableHeaderCellProps) {
  return (
    <div className={joinClasses(cls(listStyles, 'resizable-header-cell'), className)}>
      {children}
      <ColumnResizeHandle {...resizeHandle} />
    </div>
  )
}