import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { FloatingPanel } from '../components/FloatingPanel.tsx'
import {
  placeBesideAnchor,
  placeBesideAnchorAvoiding,
  placeFollowCursor,
  type RectLike,
} from '../../molecules/tooltip/placeTooltip.ts'
import { isNestedRichTooltipId } from '../../atoms/tooltipTarget.ts'
import { useTransientNotice } from '../../molecules/ui/useTransientNotice.ts'
import { TransientNotice } from '../components/TransientNotice.tsx'

interface HoverTarget<T> {
  id: string
  detail: T | null
  anchor: DOMRect
}

interface PinnedTarget<T> {
  key: string
  id: string
  detail: T | null
  left: number
  top: number
  width: number
  height: number
}

interface DetailTooltipContextValue {
  activeId: string | null
  pinnedIds: string[]
  showFromPointer: (id: string, element: HTMLElement) => void
  hideFromPointer: () => void
  togglePinned: (id: string, element: HTMLElement) => void
  showFromFocus: (id: string, element: HTMLElement) => void
  hideFromFocus: () => void
  openItemDetails?: (id: string) => void
}

const DetailTooltipContext = createContext<DetailTooltipContextValue | null>(null)

export function useOptionalDetailTooltip(): DetailTooltipContextValue | null {
  return useContext(DetailTooltipContext)
}

export function useDetailTooltip(): DetailTooltipContextValue {
  const value = useOptionalDetailTooltip()
  if (!value) {
    throw new Error('useDetailTooltip must be used within DetailTooltipHost')
  }
  return value
}

interface DetailTooltipHostProps<T> {
  loadDetail: (id: string) => T | null
  renderDetail: (detail: T, view?: { scrubbable: boolean }) => ReactNode
  renderCompare?: (details: T[], close: () => void) => ReactNode
  loadingText: string
  pinLabel: string
  unpinLabel: string
  dragLabel: string
  compareLabel: string
  exitCompareLabel: string
  maxPins?: number
  pinLimitText?: string
  /** When true, clears pinned tooltips and compare mode (e.g. crafting helper open). */
  dismissPinnedWhen?: boolean
  /** When set, immediately dismisses any hover tooltip (e.g. dedicated item details page open). */
  activeDetailItemId?: string | null
  /** When false, hide compare on pinned panels and exclude from compare mode. */
  canCompareDetail?: (detail: T) => boolean
  onOpenItemDetails?: (id: string) => void
  openDetailsLabel?: string
  children: ReactNode
}

interface Point {
  x: number
  y: number
}

function pointInRect(point: Point, rect: DOMRect, pad: number): boolean {
  return (
    point.x >= rect.left - pad &&
    point.x <= rect.right + pad &&
    point.y >= rect.top - pad &&
    point.y <= rect.bottom + pad
  )
}

function pointInTriangle(point: Point, a: Point, b: Point, c: Point): boolean {
  const sign = (p1: Point, p2: Point, p3: Point) =>
    (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)
  const d1 = sign(point, a, b)
  const d2 = sign(point, b, c)
  const d3 = sign(point, c, a)
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0
  return !(hasNegative && hasPositive)
}

function travelingTowardTooltip(point: Point, exit: Point, rect: DOMRect): boolean {
  if (pointInRect(point, rect, 8)) return true

  let cornerA: Point
  let cornerB: Point
  if (exit.x >= rect.right) {
    cornerA = { x: rect.right, y: rect.top }
    cornerB = { x: rect.right, y: rect.bottom }
  } else if (exit.x <= rect.left) {
    cornerA = { x: rect.left, y: rect.top }
    cornerB = { x: rect.left, y: rect.bottom }
  } else if (exit.y <= rect.top) {
    cornerA = { x: rect.left, y: rect.top }
    cornerB = { x: rect.right, y: rect.top }
  } else if (exit.y >= rect.bottom) {
    cornerA = { x: rect.left, y: rect.bottom }
    cornerB = { x: rect.right, y: rect.bottom }
  } else {
    return pointInRect(point, rect, 8)
  }

  return pointInTriangle(point, exit, cornerA, cornerB)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function DetailTooltipHost<T>({
  loadDetail,
  renderDetail,
  renderCompare,
  loadingText,
  pinLabel,
  unpinLabel,
  dragLabel,
  compareLabel,
  exitCompareLabel,
  maxPins,
  pinLimitText,
  dismissPinnedWhen = false,
  activeDetailItemId = null,
  canCompareDetail = () => true,
  onOpenItemDetails,
  openDetailsLabel = 'Details',
  children,
}: DetailTooltipHostProps<T>) {
  const [hover, setHover] = useState<HoverTarget<T> | null>(null)
  const [pinned, setPinned] = useState<PinnedTarget<T>[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const pinNotice = useTransientNotice()
  const [hoverCoords, setHoverCoords] = useState({ top: 8, left: 8, ready: false })
  const [altFrozen, setAltFrozen] = useState(false)
  const hoverRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const switchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const followFrame = useRef<number | null>(null)
  const hoveringTooltip = useRef(false)
  const hoveringTrigger = useRef(false)
  const hoverIdRef = useRef<string | null>(null)
  const pendingSwitch = useRef<{ id: string; element: HTMLElement } | null>(null)
  const exitPoint = useRef<Point | null>(null)
  const pointer = useRef<Point>({ x: 0, y: 0 })
  const followCursor = useRef(true)
  const altHeld = useRef(false)
  const altKeys = useRef({ left: false, right: false, generic: false })
  const hoverElement = useRef<HTMLElement | null>(null)
  const deferredHover = useRef<{ id: string; element: HTMLElement } | null>(null)
  const detailCache = useRef(new Map<string, T | null>())
  const pinCount = useRef(0)
  const dragState = useRef<{
    key: string
    offsetX: number
    offsetY: number
    width: number
    height: number
  } | null>(null)

  useEffect(() => {
    if (!dismissPinnedWhen) return
    setPinned([])
    setCompareOpen(false)
    setHover(null)
    hoverIdRef.current = null
    pinNotice.dismiss()
  }, [dismissPinnedWhen, pinNotice.dismiss])

  useEffect(() => {
    if (maxPins == null) return
    if (pinned.length < maxPins) {
      pinNotice.dismiss()
    }
  }, [maxPins, pinned.length, pinNotice.dismiss])

  const pointerTravelingToTooltip = () => {
    const rect = hoverRef.current?.getBoundingClientRect()
    const exit = exitPoint.current
    if (!rect || !exit || rect.width === 0 || rect.height === 0) return false
    return travelingTowardTooltip(pointer.current, exit, rect)
  }

  const clearHide = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current)
      hideTimer.current = null
    }
  }

  const clearSwitch = () => {
    if (switchTimer.current) {
      clearTimeout(switchTimer.current)
      switchTimer.current = null
    }
  }

  const dismissHover = useCallback(() => {
    clearHide()
    clearSwitch()
    pendingSwitch.current = null
    deferredHover.current = null
    hoverIdRef.current = null
    hoveringTrigger.current = false
    hoveringTooltip.current = false
    followCursor.current = false
    setHover(null)
  }, [])

  useEffect(() => {
    if (activeDetailItemId == null) return
    dismissHover()
  }, [activeDetailItemId, dismissHover])

  const scheduleHide = useCallback(() => {
    clearHide()
    if (altHeld.current) return
    hideTimer.current = setTimeout(() => {
      if (altHeld.current) return
      if (pointerTravelingToTooltip()) return
      if (!hoveringTooltip.current && !hoveringTrigger.current) {
        pendingSwitch.current = null
        hoverIdRef.current = null
        setHover(null)
      }
    }, 220)
  }, [])

  const resolveDetail = useCallback(
    (id: string): T | null => {
      if (detailCache.current.has(id)) {
        return detailCache.current.get(id) ?? null
      }
      const detail = loadDetail(id)
      detailCache.current.set(id, detail)
      return detail
    },
    [loadDetail],
  )

  const openHover = useCallback(
    (id: string, element: HTMLElement, follow: boolean) => {
      clearHide()
      clearSwitch()
      pendingSwitch.current = null
      hoverIdRef.current = id
      hoverElement.current = element
      followCursor.current = follow
      setHover({
        id,
        detail: resolveDetail(id),
        anchor: element.getBoundingClientRect(),
      })
    },
    [resolveDetail],
  )

  const commitPendingSwitch = useCallback(() => {
    const pending = pendingSwitch.current
    if (!pending || hoveringTooltip.current) return
    if (altHeld.current) return
    if (pointerTravelingToTooltip()) return
    if (!hoveringTrigger.current) return
    openHover(pending.id, pending.element, true)
  }, [openHover])

  const nextPinPosition = (
    left: number,
    top: number,
    width: number,
    height: number,
    existing: PinnedTarget<T>[],
  ) => {
    let nextLeft = left
    let nextTop = top
    const overlaps = (entry: PinnedTarget<T>) =>
      nextLeft < entry.left + entry.width - 24 &&
      nextLeft + width > entry.left + 24 &&
      nextTop < entry.top + entry.height - 24 &&
      nextTop + height > entry.top + 24
    let guard = 0
    while (existing.some(overlaps) && guard < 24) {
      nextLeft += 48
      nextTop += 36
      nextLeft = clamp(nextLeft, 8, Math.max(8, window.innerWidth - width - 8))
      nextTop = clamp(nextTop, 8, Math.max(8, window.innerHeight - height - 8))
      guard += 1
    }
    return {
      left: clamp(nextLeft, 8, Math.max(8, window.innerWidth - width - 8)),
      top: clamp(nextTop, 8, Math.max(8, window.innerHeight - height - 8)),
    }
  }

  const blockedByPinLimit = (existing: PinnedTarget<T>[]) => {
    if (maxPins == null) return false
    return existing.length >= maxPins
  }

  const pinHover = useCallback(() => {
    if (!hover) return
    if (pinned.some((entry) => entry.id === hover.id)) {
      hoverIdRef.current = null
      setHover(null)
      return
    }
    if (blockedByPinLimit(pinned)) {
      pinNotice.show(pinLimitText ?? 'Unpin one item before pinning another.')
      return
    }
    pinNotice.dismiss()
    pinCount.current += 1
    const rect = hoverRef.current?.getBoundingClientRect()
    const width = rect?.width ?? 380
    const height = rect?.height ?? 280
    setPinned((existing) => {
      const placed = nextPinPosition(
        rect?.left ?? hoverCoords.left,
        rect?.top ?? hoverCoords.top,
        width,
        height,
        existing,
      )
      return [
        ...existing,
        {
          key: `pin-${pinCount.current}`,
          id: hover.id,
          detail: hover.detail,
          left: placed.left,
          top: placed.top,
          width,
          height,
        },
      ]
    })
    hoverIdRef.current = null
    hoveringTooltip.current = false
    setHover(null)
  }, [hover, hoverCoords.left, hoverCoords.top, maxPins, pinLimitText, pinNotice, pinned])

  const value = useMemo<DetailTooltipContextValue>(
    () => ({
      get activeId() {
        return hoverIdRef.current
      },
      get pinnedIds() {
        return pinned.map((entry) => entry.id)
      },
      showFromPointer: (id, element) => {
        if (altHeld.current && hoverIdRef.current) {
          followCursor.current = false
          clearHide()
          clearSwitch()
          pendingSwitch.current = null
          if (hoverIdRef.current !== id) deferredHover.current = { id, element }
          return
        }
        deferredHover.current = null
        hoveringTrigger.current = true
        const nestedRich = isNestedRichTooltipId(id)
        followCursor.current = !altHeld.current && !nestedRich
        if (hoverIdRef.current && hoverIdRef.current !== id) {
          clearHide()
          clearSwitch()
          pendingSwitch.current = { id, element }
          switchTimer.current = setTimeout(() => {
            commitPendingSwitch()
          }, 120)
          return
        }
        openHover(id, element, !altHeld.current && !isNestedRichTooltipId(id))
      },
      hideFromPointer: () => {
        hoveringTrigger.current = false
        exitPoint.current = { ...pointer.current }
        clearSwitch()
        if (altHeld.current) {
          followCursor.current = false
          clearHide()
          return
        }
        followCursor.current = false
        if (pendingSwitch.current && pointerTravelingToTooltip()) {
          clearHide()
          return
        }
        pendingSwitch.current = null
        scheduleHide()
      },
      togglePinned: (id, element) => {
        pinNotice.dismiss()
        if (pinned.some((entry) => entry.id === id)) {
          setPinned((existing) => existing.filter((entry) => entry.id !== id))
          hoverIdRef.current = null
          setHover(null)
          return
        }
        if (blockedByPinLimit(pinned)) {
          openHover(id, element, false)
          pinNotice.show(pinLimitText ?? 'Unpin one item before pinning another.')
          return
        }
        openHover(id, element, false)
        pinCount.current += 1
        const placed = placeBesideAnchor(
          element.getBoundingClientRect(),
          380,
          240,
          window.innerWidth,
          window.innerHeight,
        )
        setPinned((existing) => {
          const offset = nextPinPosition(placed.left, placed.top, 380, 280, existing)
          return [
            ...existing,
            {
              key: `pin-${pinCount.current}`,
              id,
              detail: resolveDetail(id),
              left: offset.left,
              top: offset.top,
              width: 380,
              height: 280,
            },
          ]
        })
        hoverIdRef.current = null
        setHover(null)
      },
      showFromFocus: (id, element) => {
        if (altHeld.current && hoverIdRef.current) {
          clearHide()
          return
        }
        openHover(id, element, false)
      },
      hideFromFocus: () => {
        if (altHeld.current) {
          clearHide()
          return
        }
        scheduleHide()
      },
      openItemDetails: onOpenItemDetails
        ? (id: string) => {
            dismissHover()
            onOpenItemDetails(id)
          }
        : undefined,
    }),
    [
      commitPendingSwitch,
      dismissHover,
      maxPins,
      onOpenItemDetails,
      openHover,
      pinLimitText,
      pinNotice,
      pinned,
      resolveDetail,
      scheduleHide,
    ],
  )

  useEffect(() => {
    const altIsHeld = () => altKeys.current.left || altKeys.current.right || altKeys.current.generic

    const freezeShownTooltip = () => {
      altHeld.current = true
      setAltFrozen(true)
      if (!hoverIdRef.current) return
      followCursor.current = false
      pendingSwitch.current = null
      clearSwitch()
      clearHide()
    }

    const pointerInside = (element: HTMLElement | null) => {
      if (!element) return false
      return pointInRect(pointer.current, element.getBoundingClientRect(), 0)
    }

    const releaseAltHold = () => {
      if (!altHeld.current) return
      altHeld.current = false
      setAltFrozen(false)
      const deferred = deferredHover.current
      deferredHover.current = null
      if (deferred && pointerInside(deferred.element)) {
        hoveringTrigger.current = true
        openHover(deferred.id, deferred.element, true)
        return
      }
      if (!hoverIdRef.current) return
      if (hoveringTrigger.current || pointerInside(hoverElement.current)) {
        hoveringTrigger.current = true
        followCursor.current = true
        const tip = hoverRef.current?.getBoundingClientRect()
        if (!tip || !hover) return
        const placed = placeFollowCursor({
          cursorX: pointer.current.x,
          cursorY: pointer.current.y,
          width: tip.width,
          height: tip.height,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          avoid: hover.anchor,
        })
        setHoverCoords({ top: placed.top, left: placed.left, ready: true })
        return
      }
      if (hoveringTooltip.current) {
        followCursor.current = false
        clearHide()
        return
      }
      scheduleHide()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        pendingSwitch.current = null
        hoverIdRef.current = null
        setHover(null)
        setCompareOpen(false)
        pinNotice.dismiss()
        return
      }
      if (event.key !== 'Alt' && event.code !== 'AltLeft' && event.code !== 'AltRight') return
      if (event.code === 'AltRight') altKeys.current.right = true
      else if (event.code === 'AltLeft') altKeys.current.left = true
      else altKeys.current.generic = true
      freezeShownTooltip()
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== 'Alt' && event.code !== 'AltLeft' && event.code !== 'AltRight') return
      if (event.code === 'AltRight') altKeys.current.right = false
      else if (event.code === 'AltLeft') altKeys.current.left = false
      else altKeys.current.generic = false
      if (!altIsHeld()) releaseAltHold()
    }

    const onWindowBlur = () => {
      altKeys.current = { left: false, right: false, generic: false }
      releaseAltHold()
    }

    const onPointerMove = (event: PointerEvent | MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY }
      if (altHeld.current && !event.altKey) {
        altKeys.current = { left: false, right: false, generic: false }
        releaseAltHold()
      }
      if (dragState.current) {
        event.preventDefault()
        const drag = dragState.current
        setPinned((existing) =>
          existing.map((entry) => {
            if (entry.key !== drag.key) return entry
            return {
              ...entry,
              left: clamp(event.clientX - drag.offsetX, 8, window.innerWidth - drag.width - 8),
              top: clamp(event.clientY - drag.offsetY, 8, window.innerHeight - drag.height - 8),
              width: drag.width,
              height: drag.height,
            }
          }),
        )
      }
      if (!altHeld.current && followCursor.current && hoverIdRef.current && !hoveringTooltip.current) {
        if (followFrame.current == null) {
          followFrame.current = window.requestAnimationFrame(() => {
            followFrame.current = null
            if (altHeld.current || !followCursor.current) return
            const tip = hoverRef.current?.getBoundingClientRect()
            if (!tip || !hover) return
            const placed = placeFollowCursor({
              cursorX: pointer.current.x,
              cursorY: pointer.current.y,
              width: tip.width,
              height: tip.height,
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              avoid: hover.anchor,
            })
            setHoverCoords({ top: placed.top, left: placed.left, ready: true })
          })
        }
      }
      if (!pendingSwitch.current) return
      if (pointerTravelingToTooltip() || hoveringTooltip.current) {
        clearHide()
        return
      }
      commitPendingSwitch()
    }
    const onPointerUp = () => {
      const wasDraggingTooltip = dragState.current != null
      dragState.current = null
      document.body.classList.remove('is-dragging-tooltip')
      if (wasDraggingTooltip) {
        window.getSelection()?.removeAllRanges()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onWindowBlur)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('mousemove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onWindowBlur)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('mousemove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [commitPendingSwitch, hover, openHover, scheduleHide])

  useLayoutEffect(() => {
    if (!hover || !hoverRef.current) return
    const spaceBelow = window.innerHeight - hover.anchor.bottom - 16
    const spaceAbove = hover.anchor.top - 16
    const available = Math.max(spaceBelow, spaceAbove, 240)
    hoverRef.current.style.maxHeight = `${Math.min(available, window.innerHeight - 16)}px`
    const tip = hoverRef.current.getBoundingClientRect()
    const obstacles: RectLike[] = []
    for (const panel of document.querySelectorAll('.tooltip-layer.is-pinned')) {
      obstacles.push(panel.getBoundingClientRect())
    }
    const nestedRich = isNestedRichTooltipId(hover.id)
    const avoidPinned = nestedRich || obstacles.length > 0
    const placed =
      followCursor.current && !altHeld.current && !nestedRich
        ? placeFollowCursor({
            cursorX: pointer.current.x,
            cursorY: pointer.current.y,
            width: tip.width,
            height: tip.height,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            avoid: hover.anchor,
          })
        : avoidPinned
          ? placeBesideAnchorAvoiding(
              hover.anchor,
              tip.width,
              tip.height,
              window.innerWidth,
              window.innerHeight,
              obstacles,
            )
          : placeBesideAnchor(
              hover.anchor,
              tip.width,
              tip.height,
              window.innerWidth,
              window.innerHeight,
            )
    setHoverCoords({ top: placed.top, left: placed.left, ready: true })
  }, [hover, pinned.length])

  const startDrag = (key: string, event: ReactPointerEvent<HTMLDivElement>) => {
    const panel = event.currentTarget.parentElement
    if (!panel) return
    event.preventDefault()
    window.getSelection()?.removeAllRanges()
    document.body.classList.add('is-dragging-tooltip')
    const rect = panel.getBoundingClientRect()
    dragState.current = {
      key,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    }
    setPinned((existing) => {
      const current = existing.find((entry) => entry.key === key)
      if (!current) return existing
      return [...existing.filter((entry) => entry.key !== key), current]
    })
  }

  return (
    <DetailTooltipContext.Provider
      value={{
        ...value,
        activeId: hover?.id ?? null,
        pinnedIds: pinned.map((entry) => entry.id),
      }}
    >
      {children}
      <TransientNotice message={pinNotice.message} onDismiss={pinNotice.dismiss} />
      {pinned.map((entry, index) => {
        const compareCandidates = pinned.filter((row) => row.detail != null && canCompareDetail(row.detail))
        const canCompare = Boolean(renderCompare) && compareCandidates.length > 0
        const showCompareOnPanel = canCompare && entry.detail != null && canCompareDetail(entry.detail)
        return createPortal(
          <FloatingPanel
            key={entry.key}
            panelRef={null}
            top={entry.top}
            left={entry.left}
            visible
            pinned
            pinLabel={pinLabel}
            unpinLabel={unpinLabel}
            dragLabel={dragLabel}
            showCompare={showCompareOnPanel}
            compareActive={compareOpen}
            compareLabel={compareLabel}
            exitCompareLabel={exitCompareLabel}
            zIndex={100010 + index}
            onPointerEnter={() => undefined}
            onPointerLeave={() => undefined}
            onPinToggle={() => {
              pinNotice.dismiss()
              setPinned((existing) => existing.filter((item) => item.key !== entry.key))
            }}
            onCompareToggle={() => setCompareOpen((open) => !open)}
            onDragPointerDown={(event) => startDrag(entry.key, event)}
          >
            {entry.detail ? renderDetail(entry.detail, { scrubbable: true }) : <p>{loadingText}</p>}
          </FloatingPanel>,
          document.body,
        )
      })}
      {compareOpen && renderCompare
        ? createPortal(
            renderCompare(
              pinned
                .map((entry) => entry.detail)
                .filter((detail): detail is T => detail != null && canCompareDetail(detail)),
              () => setCompareOpen(false),
            ),
            document.body,
          )
        : null}
      {hover
        ? createPortal(
            <FloatingPanel
              panelRef={hoverRef}
              top={hoverCoords.top}
              left={hoverCoords.left}
              visible={hoverCoords.ready}
              pinned={false}
              pinLabel={pinLabel}
              unpinLabel={unpinLabel}
              dragLabel={dragLabel}
              compareLabel={compareLabel}
              exitCompareLabel={exitCompareLabel}
              openDetailsLabel={openDetailsLabel}
              showOpenDetails={Boolean(onOpenItemDetails && hover.detail != null && canCompareDetail(hover.detail))}
              onOpenDetails={
                value.openItemDetails && hover ? () => value.openItemDetails!(hover.id) : undefined
              }
              zIndex={100050 + pinned.length}
              onPointerEnter={() => {
                hoveringTooltip.current = true
                hoveringTrigger.current = false
                followCursor.current = false
                pendingSwitch.current = null
                clearHide()
                clearSwitch()
              }}
              onPointerLeave={() => {
                hoveringTooltip.current = false
                if (altHeld.current) {
                  clearHide()
                  return
                }
                scheduleHide()
              }}
              onPinToggle={pinHover}
            >
              {hover.detail ? renderDetail(hover.detail, { scrubbable: altFrozen }) : <p>{loadingText}</p>}
            </FloatingPanel>,
            document.body,
          )
        : null}
    </DetailTooltipContext.Provider>
  )
}
