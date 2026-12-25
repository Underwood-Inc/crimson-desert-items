import { createPortal } from 'react-dom'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { placeAboveAnchor, placeBesideAnchor } from '../../molecules/tooltip/placeTooltip.ts'
import { cls, joinClasses } from '../cls.ts'
import styles from './InfoTip.module.scss'

/**
 * Compact tip using the same glass/border language as item tooltips,
 * without pin/compare chrome. Opens on pointer hover and keyboard focus of the anchor.
 */
export function InfoTip({
  tip,
  className,
  children,
  isolatePointer = false,
  placement = 'beside',
  tipClassName,
}: {
  tip: ReactNode
  className?: string
  children: ReactNode
  /** Stops pointer events reaching hover targets under the anchor (e.g. item rows). */
  isolatePointer?: boolean
  placement?: 'beside' | 'above'
  tipClassName?: string
}) {
  const tipId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })

  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return
    const place = () => {
      const anchor = anchorRef.current
      const panel = tipRef.current
      if (!anchor || !panel) return
      const rect = anchor.getBoundingClientRect()
      const next =
        placement === 'above'
          ? placeAboveAnchor(
              rect,
              panel.offsetWidth,
              panel.offsetHeight,
              window.innerWidth,
              window.innerHeight,
            )
          : placeBesideAnchor(
              rect,
              panel.offsetWidth,
              panel.offsetHeight,
              window.innerWidth,
              window.innerHeight,
            )
      setPos(next)
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, tip, placement])

  return (
    <>
      <div
        ref={anchorRef}
        className={className}
        tabIndex={0}
        aria-describedby={open ? tipId : undefined}
        onPointerEnter={(event) => {
          if (isolatePointer) event.stopPropagation()
          setOpen(true)
        }}
        onPointerLeave={(event) => {
          if (isolatePointer) event.stopPropagation()
          setOpen(false)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {children}
      </div>
      {open
        ? createPortal(
            <div
              ref={tipRef}
              id={tipId}
              role="tooltip"
              className={joinClasses(cls(styles, 'info-tip-layer'), tipClassName)}
              style={{ top: pos.top, left: pos.left }}
            >
              {tip}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
