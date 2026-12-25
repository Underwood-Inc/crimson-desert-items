import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import appStyles from '../App.module.scss'
import { cls } from '../cls.ts'

export interface ColumnResizeHandleProps {
  columnLabel: string
  active: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLSpanElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLSpanElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLSpanElement>) => void
  onPointerCancel: (event: ReactPointerEvent<HTMLSpanElement>) => void
  onDoubleClick: (event: ReactMouseEvent<HTMLSpanElement>) => void
  onKeyDown: (event: React.KeyboardEvent<HTMLSpanElement>) => void
}

export function ColumnResizeHandle({
  columnLabel,
  active,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onDoubleClick,
  onKeyDown,
}: ColumnResizeHandleProps) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${columnLabel} column`}
      tabIndex={0}
      className={cls(appStyles, active ? 'column-resize-handle is-active' : 'column-resize-handle')}
      onPointerDown={(event) => {
        event.stopPropagation()
        onPointerDown(event)
      }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => {
        event.stopPropagation()
        onDoubleClick(event)
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    />
  )
}