import { InfoTip } from './InfoTip.tsx'
import { radarAxisLabelLines } from '../../molecules/catalog/radarAxisLabel.ts'
import { cls } from '../cls.ts'
import styles from './RadarChart.module.scss'

export interface RadarChartAxis {
  key: string
  label: string
  max: number
}

export interface RadarChartSeries {
  id: string
  label: string
  color: string
  values: Record<string, number | null>
}

export interface RadarChartProps {
  title: string
  axes: RadarChartAxis[]
  series: RadarChartSeries[]
  emptyText: string
  /** Shown in a compact (i) tooltip — not as always-visible prose. */
  scaleHelpTip?: string
}

function pointOnAxis(index: number, count: number, radius: number, cx: number, cy: number) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count
  return {
    x: cx + Math.cos(angle) * radius,
    y: cy + Math.sin(angle) * radius,
  }
}

export function RadarChart({ title, axes, series, emptyText, scaleHelpTip }: RadarChartProps) {
  const plot = 280
  const pad = 64
  const size = plot + pad * 2
  const cx = plot / 2 + pad
  const cy = plot / 2 + pad
  const radius = 92

  return (
    <section className={cls(styles, 'radar-chart')}>
      <div className={cls(styles, 'radar-chart-head')}>
        <h3>{title}</h3>
        {scaleHelpTip ? (
          <InfoTip
            tip={scaleHelpTip}
            className={cls(styles, 'radar-scale-tip')}
            tipClassName={cls(styles, 'radar-scale-tip-layer')}
            placement="above"
          >
            <span className={cls(styles, 'info-icon')} aria-label="How radar axes are scaled">
              i
            </span>
          </InfoTip>
        ) : null}
      </div>
      {axes.length < 3 || series.length === 0 ? (
        <p>{emptyText}</p>
      ) : (
        <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title}>
          {[0.25, 0.5, 0.75, 1].map((ring) => (
            <polygon
              key={ring}
              className={cls(styles, 'radar-ring')}
              points={axes
                .map((_, index) => {
                  const point = pointOnAxis(index, axes.length, radius * ring, cx, cy)
                  return `${point.x},${point.y}`
                })
                .join(' ')}
            />
          ))}
          {axes.map((axis, index) => {
            const edge = pointOnAxis(index, axes.length, radius, cx, cy)
            const labelPoint = pointOnAxis(index, axes.length, radius + 26, cx, cy)
            const lines = radarAxisLabelLines(axis.label)
            const lineOffset = lines.length > 1 ? -5 : 0
            return (
              <g key={axis.key}>
                <line className={cls(styles, 'radar-axis')} x1={cx} y1={cy} x2={edge.x} y2={edge.y} />
                <text
                  className={cls(styles, 'radar-label')}
                  x={labelPoint.x}
                  y={labelPoint.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {lines.map((line, lineIndex) => (
                    <tspan key={`${axis.key}-${lineIndex}`} x={labelPoint.x} dy={lineIndex === 0 ? lineOffset : 10}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            )
          })}
          {series.map((entry) => {
            const points = axes
              .map((axis, index) => {
                const raw = entry.values[axis.key]
                const ratio = raw == null || axis.max <= 0 ? 0 : Math.max(0, Math.min(1, raw / axis.max))
                const point = pointOnAxis(index, axes.length, radius * ratio, cx, cy)
                return `${point.x},${point.y}`
              })
              .join(' ')
            return (
              <polygon
                key={entry.id}
                className={cls(styles, 'radar-series')}
                points={points}
                fill={entry.color}
                stroke={entry.color}
              />
            )
          })}
        </svg>
      )}
      {series.length > 0 ? (
        <ul className={cls(styles, 'radar-legend')}>
          {series.map((entry) => (
            <li key={entry.id}>
              <span className={cls(styles, 'radar-swatch')} style={{ background: entry.color }} />
              {entry.label}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
