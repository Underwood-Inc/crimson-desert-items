import type { ReactNode, SyntheticEvent } from 'react'
import { useOptionalDetailTooltip } from '../tooltip/DetailTooltipHost.tsx'

export interface RichTooltipTriggerProps {
  tooltipId: string
  className?: string
  children: ReactNode
  /** Isolates pointer events so parent hover targets (e.g. item rows) do not open. */
  isolatePointer?: boolean
  /** Accessible name for the coin trigger (omit unit words when a parent price already announces them). */
  accessibleName?: string
}

export function RichTooltipTrigger({
  tooltipId,
  className,
  children,
  isolatePointer = false,
  accessibleName,
}: RichTooltipTriggerProps) {
  const tooltip = useOptionalDetailTooltip()
  const active = tooltip != null && (tooltip.activeId === tooltipId || tooltip.pinnedIds.includes(tooltipId))

  if (!tooltip) {
    return <span className={className}>{children}</span>
  }

  const stopIfNeeded = (event: SyntheticEvent<HTMLElement>) => {
    if (isolatePointer) event.stopPropagation()
  }

  return (
    <span
      className={[className, active ? 'is-tooltip-active' : '', 'rich-tooltip-trigger']
        .filter(Boolean)
        .join(' ')}
      tabIndex={0}
      role="button"
      aria-label={accessibleName}
      onPointerEnter={(event) => {
        stopIfNeeded(event)
        tooltip.showFromPointer(tooltipId, event.currentTarget)
      }}
      onPointerLeave={(event) => {
        stopIfNeeded(event)
        tooltip.hideFromPointer()
      }}
      onFocus={(event) => tooltip.showFromFocus(tooltipId, event.currentTarget)}
      onBlur={() => tooltip.hideFromFocus()}
      onClick={(event) => {
        stopIfNeeded(event)
        tooltip.togglePinned(tooltipId, event.currentTarget)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          tooltip.togglePinned(tooltipId, event.currentTarget)
        }
      }}
    >
      {children}
    </span>
  )
}