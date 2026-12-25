import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from 'react'
import { cls } from '../cls.ts'
import styles from './FloatingPanel.module.scss'

export interface FloatingPanelProps {
  panelRef: Ref<HTMLDivElement>
  top: number
  left: number
  visible: boolean
  pinned: boolean
  wide?: boolean
  pinLabel: string
  unpinLabel: string
  dragLabel: string
  showCompare?: boolean
  compareActive?: boolean
  compareLabel?: string
  exitCompareLabel?: string
  showOpenDetails?: boolean
  openDetailsLabel?: string
  onOpenDetails?: () => void
  zIndex: number
  children: ReactNode
  onPointerEnter: () => void
  onPointerLeave: () => void
  onPinToggle: () => void
  onCompareToggle?: () => void
  onDragPointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void
}

export function FloatingPanel({
  panelRef,
  top,
  left,
  visible,
  pinned,
  wide = false,
  pinLabel,
  unpinLabel,
  dragLabel,
  showCompare = false,
  compareActive = false,
  compareLabel = 'Compare',
  exitCompareLabel = 'Exit compare',
  showOpenDetails = false,
  openDetailsLabel = 'Open full details',
  onOpenDetails,
  zIndex,
  children,
  onPointerEnter,
  onPointerLeave,
  onPinToggle,
  onCompareToggle,
  onDragPointerDown,
}: FloatingPanelProps) {
  return (
    <div
      ref={panelRef}
      className={cls(styles, 'tooltip-layer', pinned && 'is-pinned', wide && 'is-comparing')}
      role="tooltip"
      tabIndex={-1}
      style={{
        top,
        left,
        zIndex,
        visibility: visible ? 'visible' : 'hidden',
      }}
      onMouseEnter={onPointerEnter}
      onMouseLeave={onPointerLeave}
    >
      <div
        className={cls(styles, pinned ? 'tooltip-chrome is-draggable' : 'tooltip-chrome')}
        onPointerDown={
          pinned
            ? (event) => {
                event.preventDefault()
                onDragPointerDown?.(event)
              }
            : undefined
        }
      >
        {pinned ? (
          <span className={cls(styles, 'tooltip-drag')} aria-hidden="true">
            {dragLabel}
          </span>
        ) : (
          <span />
        )}
        <div className={cls(styles, 'tooltip-actions')}>
          {showOpenDetails ? (
            <button
              type="button"
              className={cls(styles, 'tooltip-open-details')}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => onOpenDetails?.()}
            >
              {openDetailsLabel}
            </button>
          ) : null}
          {showCompare ? (
            <button
              type="button"
              className={cls(styles, compareActive ? 'tooltip-compare is-active' : 'tooltip-compare')}
              aria-label={compareActive ? exitCompareLabel : compareLabel}
              title={compareActive ? exitCompareLabel : compareLabel}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onCompareToggle}
            >
              {compareActive ? exitCompareLabel : compareLabel}
            </button>
          ) : null}
          <button
            type="button"
            className={cls(styles, pinned ? 'tooltip-pin is-pinned' : 'tooltip-pin')}
            aria-label={pinned ? unpinLabel : pinLabel}
            title={pinned ? unpinLabel : pinLabel}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onPinToggle}
          >
            {pinned ? '📌' : '📍'}
          </button>
        </div>
      </div>
      <div className={cls(styles, 'tooltip-scroll')}>{children}</div>
    </div>
  )
}
