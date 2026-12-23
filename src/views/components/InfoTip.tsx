import { createPortal } from 'react-dom'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { placeBesideAnchor } from '../../molecules/tooltip/placeTooltip.ts'

/**
 * Compact tip using the same glass/border language as item tooltips,
 * without pin/compare chrome. Opens on pointer hover and keyboard focus of the anchor.
 */
export function InfoTip({
  tip,
  className,
  children,
}: {
  tip: string
  className?: string
  children: ReactNode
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
      const next = placeBesideAnchor(
        anchor.getBoundingClientRect(),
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
  }, [open, tip])

  return (
    <>
      <div
        ref={anchorRef}
        className={className}
        tabIndex={0}
        aria-describedby={open ? tipId : undefined}
        onPointerEnter={() => setOpen(true)}
        onPointerLeave={() => setOpen(false)}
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
              className="info-tip-layer"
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
