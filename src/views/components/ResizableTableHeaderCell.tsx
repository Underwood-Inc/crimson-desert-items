import type { ReactNode } from 'react'
import { clsAllowGlobal } from '../cls.ts'
import appStyles from '../App.module.scss'
import resizeStyles from './ResizableHtmlTable.module.scss'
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
    <div className={clsAllowGlobal(resizeStyles, appStyles, 'resizable-header-cell', className)}>
      {children}
      <ColumnResizeHandle {...resizeHandle} />
    </div>
  )
}