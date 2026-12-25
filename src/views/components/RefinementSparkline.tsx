import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { cls } from '../cls.ts'
import styles from './RefinementGauge.module.scss'

const CHART_HEIGHT = 30
const MIN_CHART_WIDTH = 48
const HORIZONTAL_INSET = 10

export function curveLayout(values: Array<number | null>, width: number, height: number) {
  const numeric = values.map((value) => value ?? 0)
  const min = Math.min(...numeric)
  const max = Math.max(...numeric)
  const span = Math.max(1, values.length - 1)
  return values.map((value, index) => {
    const x = HORIZONTAL_INSET + (index / span) * (width - 2 * HORIZONTAL_INSET)
    const ratio = max === min ? 0.5 : ((value ?? min) - min) / (max - min)
    const y = height - 4 - ratio * (height - 8)
    return { x, y }
  })
}

export interface RefinementSparklineProps {
  values: Array<number | null>
  levelIndex: number
  minLevel: number
  maxLevel: number
  price?: boolean
  interactive: boolean
  onLevelPick: (level: number) => void
}

function levelFromClientX(clientX: number, rect: DOMRect, minLevel: number, maxLevel: number): number {
  const span = Math.max(1, maxLevel - minLevel)
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
  return Math.min(maxLevel, Math.max(minLevel, Math.round(minLevel + ratio * span)))
}

export function RefinementSparkline({
  values,
  levelIndex,
  minLevel,
  maxLevel,
  price,
  interactive,
  onLevelPick,
}: RefinementSparklineProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(220)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = (contentWidth: number) => {
      if (contentWidth > 0) setWidth(Math.max(MIN_CHART_WIDTH, Math.round(contentWidth)))
    }
    measure(el.getBoundingClientRect().width)
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? 0
      measure(next)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const layout = curveLayout(values, width, CHART_HEIGHT)
  const points = layout.map((point) => `${point.x},${point.y}`).join(' ')
  const index = Math.min(layout.length - 1, Math.max(0, levelIndex))
  const mark = layout[index]
  const playheadSteps = Math.max(1, values.length - 1)
  const playheadIndex = Math.min(values.length - 1, Math.max(0, levelIndex))
  const x = mark?.x ?? HORIZONTAL_INSET + (playheadIndex / playheadSteps) * (width - 2 * HORIZONTAL_INSET)
  const y = mark?.y ?? CHART_HEIGHT / 2

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !wrapRef.current) return
    onLevelPick(levelFromClientX(event.clientX, wrapRef.current.getBoundingClientRect(), minLevel, maxLevel))
  }

  return (
    <div
      ref={wrapRef}
      className={cls(styles, 'refine-lane-chart')}
      role={interactive ? 'presentation' : undefined}
      onClick={interactive ? onPointer : undefined}
      onKeyDown={undefined}
    >
      <svg
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        aria-hidden="true"
        focusable="false"
        data-refinement-sparkline=""
      >
        <polyline
          fill="none"
          stroke={price ? '#9a9184' : '#edae49'}
          strokeWidth={price ? 1.4 : 1.6}
          vectorEffect="non-scaling-stroke"
          points={points}
        />
        <line
          className={cls(styles, 'refine-playhead')}
          x1={x}
          x2={x}
          y1="0"
          y2={CHART_HEIGHT}
          vectorEffect="non-scaling-stroke"
        />
        <circle data-refinement-chart-marker="" cx={x} cy={y} r="3" fill="#f9df74" />
      </svg>
      <span className={cls(styles, 'visually-hidden')}>{values[index]}</span>
    </div>
  )
}