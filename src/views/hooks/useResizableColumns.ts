import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  buildGridTemplateColumns,
  buildTableLayoutWidthPx,
  COLUMN_RESIZE_KEYBOARD_STEP_PX,
  type ColumnResizeSpec,
  readColumnWidthsFromStorage,
  resizeColumnByDelta,
  resetColumnAtIndex,
  sumGridTableMinWidthPx,
  fitColumnsToContainer,
  writeColumnWidthsToStorage,
} from '../../molecules/ui/columnResize.ts'
import type { ColumnResizeHandleProps } from '../components/ColumnResizeHandle.tsx'

export interface UseResizableColumnsOptions {
  tableId: string
  layoutKey: string
  columns: ColumnResizeSpec[]
  leadingFixedPx?: number
  gapPx?: number
  horizontalPaddingPx?: number
  containerWidthPx?: number
}

interface ActiveDrag {
  index: number
  pointerId: number
  startX: number
  startWidth: number
}

export interface ResizableColumnsResult {
  columnWidths: number[]
  gridTemplateColumns: string | undefined
  tableMinWidthPx: number
  isDragging: boolean
  resizeHandleProps: (columnIndex: number) => Omit<ColumnResizeHandleProps, 'columnLabel'> & {
    columnLabel: string
  }
  resizableTableStyle: { minWidth: string; width: string }
  resizableColGroup: Array<{ key: string; widthPx: number }>
}

function columnStructureKey(specs: ColumnResizeSpec[]): string {
  return specs.map((spec) => spec.id).join('|')
}

function columnDefaultsKey(specs: ColumnResizeSpec[]): string {
  return specs.map((spec) => `${spec.id}:${spec.defaultWidthPx}`).join('|')
}

export function useResizableColumns({
  tableId,
  layoutKey,
  columns,
  leadingFixedPx = 0,
  gapPx = 8,
  horizontalPaddingPx = 0,
  containerWidthPx,
}: UseResizableColumnsOptions): ResizableColumnsResult {
  const specsRef = useRef(columns)
  specsRef.current = columns
  const structureKey = columnStructureKey(columns)
  const defaultsKey = columnDefaultsKey(columns)

  const [widths, setWidths] = useState<number[]>(() =>
    readColumnWidthsFromStorage(tableId, layoutKey, columns),
  )
  const widthsRef = useRef(widths)
  widthsRef.current = widths
  const [isDragging, setIsDragging] = useState(false)
  const dragRef = useRef<ActiveDrag | null>(null)

  useEffect(() => {
    if (dragRef.current) return
    setWidths(readColumnWidthsFromStorage(tableId, layoutKey, specsRef.current))
  }, [tableId, layoutKey, structureKey, defaultsKey])

  const persistWidths = useCallback(
    (next: number[]) => {
      writeColumnWidthsToStorage(tableId, layoutKey, next)
    },
    [tableId, layoutKey],
  )

  const commitWidths = useCallback(
    (updater: (current: number[]) => number[]) => {
      setWidths((current) => {
        const next = updater(current)
        persistWidths(next)
        return next
      })
    },
    [persistWidths],
  )

  const adjustColumn = useCallback(
    (index: number, deltaPx: number) => {
      const specs = specsRef.current
      const spec = specs[index]
      if (!spec) return
      commitWidths((current) => {
        const next = [...current]
        next[index] = resizeColumnByDelta(current[index] ?? spec.defaultWidthPx, deltaPx, spec)
        return next
      })
    },
    [commitWidths],
  )

  const endDrag = useCallback(() => {
    dragRef.current = null
    setIsDragging(false)
    if (typeof document !== 'undefined') {
      document.body.classList.remove('is-column-resizing')
    }
  }, [])

  const resizeHandleProps = useCallback(
    (columnIndex: number) => {
      const specs = specsRef.current
      const spec = specs[columnIndex]
      const columnLabel = spec?.label ?? `Column ${columnIndex + 1}`
      const active = isDragging && dragRef.current?.index === columnIndex

      return {
        columnLabel,
        active,
        onPointerDown: (event: ReactPointerEvent<HTMLSpanElement>) => {
          if (!spec) return
          event.preventDefault()
          event.stopPropagation()
          event.currentTarget.setPointerCapture(event.pointerId)
          dragRef.current = {
            index: columnIndex,
            pointerId: event.pointerId,
            startX: event.clientX,
            startWidth: widthsRef.current[columnIndex] ?? spec.defaultWidthPx,
          }
          setIsDragging(true)
          document.body.classList.add('is-column-resizing')
        },
        onPointerMove: (event: ReactPointerEvent<HTMLSpanElement>) => {
          const drag = dragRef.current
          if (!drag || drag.index !== columnIndex || drag.pointerId !== event.pointerId) return
          event.preventDefault()
          const delta = event.clientX - drag.startX
          const columnSpec = specsRef.current[columnIndex]
          if (!columnSpec) return
          const nextWidth = resizeColumnByDelta(drag.startWidth, delta, columnSpec)
          setWidths((current) => {
            const next = [...current]
            next[columnIndex] = nextWidth
            return next
          })
        },
        onPointerUp: (event: ReactPointerEvent<HTMLSpanElement>) => {
          const drag = dragRef.current
          if (!drag || drag.index !== columnIndex) return
          event.preventDefault()
          event.stopPropagation()
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
          persistWidths(widthsRef.current)
          endDrag()
        },
        onPointerCancel: (event: ReactPointerEvent<HTMLSpanElement>) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
          setWidths(readColumnWidthsFromStorage(tableId, layoutKey, specsRef.current))
          endDrag()
        },
        onDoubleClick: () => {
          commitWidths((current) => resetColumnAtIndex(current, columnIndex, specsRef.current))
        },
        onKeyDown: (event: React.KeyboardEvent<HTMLSpanElement>) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault()
            adjustColumn(columnIndex, -COLUMN_RESIZE_KEYBOARD_STEP_PX)
          } else if (event.key === 'ArrowRight') {
            event.preventDefault()
            adjustColumn(columnIndex, COLUMN_RESIZE_KEYBOARD_STEP_PX)
          }
        },
      }
    },
    [adjustColumn, commitWidths, endDrag, isDragging, layoutKey, persistWidths, tableId],
  )

  useEffect(() => {
    if (!isDragging) return
    const onPointerUpGlobal = () => {
      if (dragRef.current) {
        persistWidths(widthsRef.current)
      }
      endDrag()
    }
    window.addEventListener('pointerup', onPointerUpGlobal)
    return () => window.removeEventListener('pointerup', onPointerUpGlobal)
  }, [endDrag, isDragging, persistWidths])

  const specs = specsRef.current
  const fillsContainer =
    containerWidthPx != null &&
    containerWidthPx > 0 &&
    specs.some((spec) => spec.fillBehavior != null)
  const layoutWidths = fillsContainer
    ? fitColumnsToContainer(containerWidthPx, specs, widths)
    : widths

  const gridTemplateColumns =
    specs.length > 0 ? buildGridTemplateColumns(leadingFixedPx, layoutWidths) : undefined

  const tableMinWidthPx =
    leadingFixedPx > 0
      ? sumGridTableMinWidthPx(leadingFixedPx, gapPx, layoutWidths, horizontalPaddingPx)
      : buildTableLayoutWidthPx(layoutWidths, horizontalPaddingPx)

  const resizableTableStyle = fillsContainer
    ? { width: '100%', minWidth: '0px' }
    : {
        minWidth: `${tableMinWidthPx}px`,
        width: `${tableMinWidthPx}px`,
      }

  const resizableColGroup = specs.map((spec, index) => ({
    key: spec.id,
    widthPx: layoutWidths[index] ?? spec.defaultWidthPx,
  }))

  return {
    columnWidths: widths,
    gridTemplateColumns,
    tableMinWidthPx,
    isDragging,
    resizeHandleProps,
    resizableTableStyle,
    resizableColGroup,
  }
}