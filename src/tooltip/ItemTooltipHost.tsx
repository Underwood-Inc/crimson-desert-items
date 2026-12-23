import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ItemTooltipContent } from '../components/ItemTooltipContent.tsx'
import type { ItemRecord, MetricDefinition } from '../data/types.ts'

interface TooltipTarget {
  itemId: string
  item: ItemRecord | null
  anchor: DOMRect
}

interface ItemTooltipContextValue {
  activeId: string | null
  showFromPointer: (itemId: string, element: HTMLElement) => void
  hideFromPointer: () => void
  togglePinned: (itemId: string, element: HTMLElement) => void
  showFromFocus: (itemId: string, element: HTMLElement) => void
  hideFromFocus: () => void
}

const ItemTooltipContext = createContext<ItemTooltipContextValue | null>(null)

export function useItemTooltip(): ItemTooltipContextValue {
  const value = useContext(ItemTooltipContext)
  if (!value) {
    throw new Error('useItemTooltip must be used within ItemTooltipHost')
  }
  return value
}

interface ItemTooltipHostProps {
  metricsByKey: Map<string, MetricDefinition>
  loadItem: (itemId: string) => ItemRecord | null
  children: ReactNode
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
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

export function ItemTooltipHost({ metricsByKey, loadItem, children }: ItemTooltipHostProps) {
  const [target, setTarget] = useState<TooltipTarget | null>(null)
  const [coords, setCoords] = useState({ top: 8, left: 8, ready: false })
  const tooltipRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const switchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hoveringTooltip = useRef(false)
  const hoveringTrigger = useRef(false)
  const pinnedRef = useRef(false)
  const targetIdRef = useRef<string | null>(null)
  const pendingSwitch = useRef<{ itemId: string; element: HTMLElement } | null>(null)
  const exitPoint = useRef<Point | null>(null)
  const pointer = useRef<Point>({ x: 0, y: 0 })
  const detailCache = useRef(new Map<string, ItemRecord | null>())

  const pointerTravelingToTooltip = () => {
    const rect = tooltipRef.current?.getBoundingClientRect()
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

  const scheduleHide = useCallback(() => {
    if (pinnedRef.current) return
    clearHide()
    hideTimer.current = setTimeout(() => {
      if (pointerTravelingToTooltip()) return
      if (!hoveringTooltip.current && !hoveringTrigger.current && !pinnedRef.current) {
        pendingSwitch.current = null
        targetIdRef.current = null
        setTarget(null)
      }
    }, 220)
  }, [])

  const resolveItem = useCallback(
    (itemId: string): ItemRecord | null => {
      if (detailCache.current.has(itemId)) {
        return detailCache.current.get(itemId) ?? null
      }
      const detail = loadItem(itemId)
      detailCache.current.set(itemId, detail)
      return detail
    },
    [loadItem],
  )

  const openAt = useCallback(
    (itemId: string, element: HTMLElement) => {
      clearHide()
      clearSwitch()
      pendingSwitch.current = null
      targetIdRef.current = itemId
      setTarget({
        itemId,
        item: resolveItem(itemId),
        anchor: element.getBoundingClientRect(),
      })
    },
    [resolveItem],
  )

  const commitPendingSwitch = useCallback(() => {
    const pending = pendingSwitch.current
    if (!pending || pinnedRef.current || hoveringTooltip.current) return
    if (pointerTravelingToTooltip()) return
    if (!hoveringTrigger.current) return
    openAt(pending.itemId, pending.element)
  }, [openAt])

  const value = useMemo<ItemTooltipContextValue>(
    () => ({
      get activeId() {
        return targetIdRef.current
      },
      showFromPointer: (itemId, element) => {
        hoveringTrigger.current = true
        if (pinnedRef.current && targetIdRef.current !== itemId) {
          return
        }
        if (targetIdRef.current && targetIdRef.current !== itemId && !pinnedRef.current) {
          clearHide()
          clearSwitch()
          pendingSwitch.current = { itemId, element }
          switchTimer.current = setTimeout(() => {
            commitPendingSwitch()
          }, 120)
          return
        }
        openAt(itemId, element)
      },
      hideFromPointer: () => {
        hoveringTrigger.current = false
        exitPoint.current = { ...pointer.current }
        clearSwitch()
        if (pendingSwitch.current && pointerTravelingToTooltip()) {
          clearHide()
          return
        }
        pendingSwitch.current = null
        scheduleHide()
      },
      togglePinned: (itemId, element) => {
        const same = pinnedRef.current && targetIdRef.current === itemId
        pinnedRef.current = !same
        if (pinnedRef.current) {
          openAt(itemId, element)
        } else {
          targetIdRef.current = null
          setTarget(null)
        }
      },
      showFromFocus: (itemId, element) => {
        openAt(itemId, element)
      },
      hideFromFocus: () => {
        scheduleHide()
      },
    }),
    [commitPendingSwitch, openAt, scheduleHide],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        pinnedRef.current = false
        pendingSwitch.current = null
        targetIdRef.current = null
        setTarget(null)
      }
    }
    const onPointerMove = (event: PointerEvent | MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY }
      if (!pendingSwitch.current || pinnedRef.current) return
      if (pointerTravelingToTooltip() || hoveringTooltip.current) {
        clearHide()
        return
      }
      commitPendingSwitch()
    }
    const onPointer = (event: MouseEvent) => {
      if (!pinnedRef.current) return
      const node = event.target as Node
      if (tooltipRef.current?.contains(node)) return
      if (node instanceof Element && node.closest('.item-row')) return
      pinnedRef.current = false
      targetIdRef.current = null
      setTarget(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('mousemove', onPointerMove)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('mousemove', onPointerMove)
    }
  }, [commitPendingSwitch])

  useLayoutEffect(() => {
    if (!target || !tooltipRef.current) return
    const tip = tooltipRef.current.getBoundingClientRect()
    const pad = 8
    const width = tip.width
    const height = tip.height
    const anchor = target.anchor

    let left = anchor.right - 2
    let top = anchor.top
    if (left + width > window.innerWidth - pad) {
      left = anchor.left - width + 2
    }
    if (left < pad) {
      left = clamp(anchor.left, pad, window.innerWidth - width - pad)
      top = anchor.bottom - 2
    }
    top = clamp(top, pad, window.innerHeight - height - pad)
    left = clamp(left, pad, window.innerWidth - width - pad)
    setCoords({ top, left, ready: true })
  }, [target])

  return (
    <ItemTooltipContext.Provider value={{ ...value, activeId: target?.itemId ?? null }}>
      {children}
      {target
        ? createPortal(
            <div
              ref={tooltipRef}
              className="tooltip-layer"
              role="tooltip"
              tabIndex={-1}
              style={{
                top: coords.top,
                left: coords.left,
                visibility: coords.ready ? 'visible' : 'hidden',
              }}
              onMouseEnter={() => {
                hoveringTooltip.current = true
                hoveringTrigger.current = false
                pendingSwitch.current = null
                clearHide()
                clearSwitch()
              }}
              onMouseLeave={() => {
                hoveringTooltip.current = false
                scheduleHide()
              }}
            >
              <div className="tooltip-scroll">
                {target.item ? (
                  <ItemTooltipContent item={target.item} metricsByKey={metricsByKey} />
                ) : (
                  <p>Loading item details…</p>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </ItemTooltipContext.Provider>
  )
}
