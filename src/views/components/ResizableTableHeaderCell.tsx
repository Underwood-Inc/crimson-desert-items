import type { ReactNode } from 'react'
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
    <div className={className ? `resizable-header-cell ${className}` : 'resizable-header-cell'}>
      {children}
      <ColumnResizeHandle {...resizeHandle} />
    </div>
  )
}