import { useId, useRef, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react'
import { cls } from '../cls.ts'
import styles from './RefinementGauge.module.scss'
import type { RefinementChip } from '../../molecules/catalog/refinementTypes.ts'
import type { RefinementCurve, RefinementLevelView, RefinementNote } from '../../molecules/catalog/refinementView.ts'
import { MaterialTooltipTrigger } from './MaterialTooltipTrigger.tsx'
import { IconImage } from './IconImage.tsx'
import { presentRefinementStats } from '../../molecules/item/statPresentation.ts'
import { ItemStatsDisplay } from './ItemStatsDisplay.tsx'
import { Price } from './Price.tsx'

export interface RefinementGaugeProps {
  title: string
  interactive: boolean
  compact?: boolean
  minLevel: number
  maxLevel: number
  minLabel: string
  maxLabel: string
  level: number
  readout: RefinementLevelView
  curves: RefinementCurve[]
  altLevels: number[]
  artifactLevel: number | null
  leftover: string[]
  leftoverNotes?: RefinementNote[]
  statsLabel: string
  materialsLabel: string
  orLabel: string
  reachedFromLabel: string
  altMarkerLabel: string
  artifactMarkerLabel: string
  onLevelChange?: (level: number) => void
  materialItemId?: (name: string) => string | null
  assetBaseUrl: string
}

function RefinementMaterialChip({
  chip,
  materialItemId,
}: {
  chip: RefinementChip
  materialItemId?: (name: string) => string | null
}) {
  const body = (
    <>
      {chip.icon ? <IconImage src={chip.icon} alt="" loading="lazy" /> : null}
      <b>{chip.quantity}</b> {chip.name}
    </>
  )
  if (!materialItemId) {
    return (
      <span className={cls(styles, 'refine-chip')} key={`${chip.quantity}-${chip.name}`}>
        {body}
      </span>
    )
  }
  return (
    <MaterialTooltipTrigger
      key={`${chip.quantity}-${chip.name}`}
      name={chip.name}
      materialItemId={materialItemId}
      className={cls(styles, 'refine-chip')}
    >
      {body}
    </MaterialTooltipTrigger>
  )
}

function curveLayout(values: Array<number | null>, width: number, height: number) {
  const numeric = values.map((value) => value ?? 0)
  const min = Math.min(...numeric)
  const max = Math.max(...numeric)
  const span = Math.max(1, values.length - 1)
  return values.map((value, index) => {
    const x = 10 + (index / span) * (width - 20)
    const ratio = max === min ? 0.5 : ((value ?? min) - min) / (max - min)
    const y = height - 4 - ratio * (height - 8)
    return { x, y }
  })
}

function levelFromClientX(clientX: number, rect: DOMRect, minLevel: number, maxLevel: number): number {
  const span = Math.max(1, maxLevel - minLevel)
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
  return Math.min(maxLevel, Math.max(minLevel, Math.round(minLevel + ratio * span)))
}

export function RefinementGauge({
  title,
  interactive,
  compact = false,
  minLevel,
  maxLevel,
  minLabel,
  maxLabel,
  level,
  readout,
  curves,
  altLevels,
  artifactLevel,
  leftover,
  leftoverNotes,
  statsLabel,
  materialsLabel,
  orLabel,
  reachedFromLabel,
  altMarkerLabel,
  artifactMarkerLabel,
  materialItemId,
  onLevelChange,
  assetBaseUrl,
}: RefinementGaugeProps) {
  const labelId = useId()
  const trackRef = useRef<HTMLDivElement>(null)
  const span = Math.max(1, maxLevel - minLevel)
  const selectedRatio = (level - minLevel + 0.5) / (span + 1)
  const fill = ((level - minLevel + 1) / (span + 1)) * 100

  const setLevel = (next: number) => {
    if (!interactive) return
    onLevelChange?.(Math.min(maxLevel, Math.max(minLevel, next)))
  }

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !trackRef.current) return
    event.preventDefault()
    trackRef.current.setPointerCapture(event.pointerId)
    setLevel(levelFromClientX(event.clientX, trackRef.current.getBoundingClientRect(), minLevel, maxLevel))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      setLevel(level + 1)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      setLevel(level - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setLevel(minLevel)
    } else if (event.key === 'End') {
      event.preventDefault()
      setLevel(maxLevel)
    }
  }

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!interactive || document.activeElement !== trackRef.current) return
    event.preventDefault()
    setLevel(level + (event.deltaY > 0 || event.deltaX > 0 ? 1 : -1))
  }

  const playheadX = (count: number) => {
    const index = Math.min(count - 1, Math.max(0, level - minLevel))
    const steps = Math.max(1, count - 1)
    return 10 + (index / steps) * 200
  }

  return (
    <div className={cls(styles, compact ? 'refine-gauge is-compact' : 'refine-gauge')}>
      <div className={cls(styles, 'refine-gauge-head')}>
        <h3 id={labelId}>{title}</h3>
        <span>
          {minLabel} → {maxLabel}
        </span>
      </div>
      <div
        ref={trackRef}
        className={cls(styles, interactive ? 'refine-track' : 'refine-track is-locked')}
        style={{ '--refine-thumb-ratio': selectedRatio } as React.CSSProperties}
        role="slider"
        tabIndex={interactive ? 0 : -1}
        aria-labelledby={labelId}
        aria-valuemin={minLevel}
        aria-valuemax={maxLevel}
        aria-valuenow={level}
        aria-valuetext={readout.label}
        aria-disabled={!interactive}
        onPointerDown={(event) => {
          trackRef.current?.focus()
          onPointer(event)
        }}
        onPointerMove={(event) => {
          if (event.buttons !== 1) return
          onPointer(event)
        }}
        onKeyDown={onKeyDown}
        onWheel={onWheel}
      >
        <div className={cls(styles, 'refine-track-bar')} style={{ background: `linear-gradient(90deg, #c68214, #f9df74 ${fill}%, #3a3122 ${fill}%)` }}>
          {Array.from({ length: span + 1 }, (_, index) => {
            const mark = minLevel + index
            return (
              <i
                key={mark}
                className={[altLevels.includes(mark) ? 'has-alt' : '', artifactLevel === mark ? 'has-artifact' : ''].filter(Boolean).join(' ')}
              />
            )
          })}
        </div>
        <div className={cls(styles, 'refine-thumb')} aria-hidden="true" />
      </div>
      <div className={cls(styles, 'refine-ends')}>
        <span>{minLabel}</span>
        <b>{readout.label}</b>
        <span>{maxLabel}</span>
      </div>
      {altLevels.length > 0 || artifactLevel != null ? (
        <div className={cls(styles, 'refine-legend')}>
          {altLevels.length > 0 ? (
            <span>
              <i />
              {altMarkerLabel}
            </span>
          ) : null}
          {artifactLevel != null ? (
            <span>
              <u />
              {artifactMarkerLabel}
            </span>
          ) : null}
        </div>
      ) : null}
      {curves.map((curve) => {
        const layout = curveLayout(curve.values, 220, 30)
        const points = layout.map((point) => `${point.x},${point.y}`).join(' ')
        const index = Math.min(layout.length - 1, Math.max(0, level - minLevel))
        const mark = layout[index]
        const x = mark?.x ?? playheadX(curve.values.length)
        const y = mark?.y ?? 15
        const selected = curve.values[index]
        return (
          <div className={cls(styles, curve.price ? 'refine-lane is-price' : 'refine-lane')} key={curve.label}>
            <div className={cls(styles, 'refine-lane-name')}>{curve.label}</div>
            <svg
              viewBox="0 0 220 30"
              preserveAspectRatio="none"
              onClick={(event) => {
                if (!interactive) return
                const rect = event.currentTarget.getBoundingClientRect()
                setLevel(levelFromClientX(event.clientX, rect, minLevel, maxLevel))
              }}
            >
              <polyline fill="none" stroke={curve.price ? '#9a9184' : '#edae49'} strokeWidth={curve.price ? 1.4 : 1.6} points={points} />
              <line className={cls(styles, 'refine-playhead')} x1={x} x2={x} y1="0" y2="30" />
              <circle cx={x} cy={y} r="3" fill="#f9df74" />
            </svg>
            <div className={cls(styles, 'refine-lane-range')}>{interactive ? curve.range : curve.range}</div>
            <span className={cls(styles, 'visually-hidden')}>{selected}</span>
          </div>
        )
      })}
      <div className={cls(styles, 'refine-readout')}>
        <div className={cls(styles, 'refine-readout-title')}>
          <b>{readout.label}</b>
          {readout.reachedFrom ? (
            <span>
              {reachedFromLabel} {readout.reachedFrom}
            </span>
          ) : null}
        </div>
        {readout.stats.length > 0 || readout.statText.length > 0 ? (
          <>
            <div className={cls(styles, 'refine-label')}>{statsLabel}</div>
            <ItemStatsDisplay
              groups={presentRefinementStats(
                readout.stats.map((stat) => ({
                  label: stat.label,
                  value: stat.value,
                  delta: stat.delta,
                })),
              )}
              assetBaseUrl={assetBaseUrl ?? '/'}
              className={cls(styles, 'refine-stats-panel')}
              prose={[...readout.stats.flatMap((stat) => stat.stored), ...readout.statText]}
            />
          </>
        ) : null}
        {readout.materials.length > 0 || readout.materialText.length > 0 || readout.materialSets.length > 0 ? (
          <>
            <div className={cls(styles, 'refine-label')}>{materialsLabel}</div>
            <div className={cls(styles, 'refine-chips')}>
              {(readout.materialSets[0]?.chips ?? readout.materials).map((chip) => (
                <RefinementMaterialChip key={`${chip.quantity}-${chip.name}`} chip={chip} materialItemId={materialItemId} />
              ))}
            </div>
            {readout.materialSets.length > 1
              ? readout.materialSets.slice(1).map((entry) => (
                  <div key={entry.stored.join('|') || entry.chips.map((chip) => chip.name).join('|')}>
                    <div className={cls(styles, 'refine-chips')}>
                      {entry.chips.map((chip) => (
                        <RefinementMaterialChip key={`${chip.quantity}-${chip.name}`} chip={chip} materialItemId={materialItemId} />
                      ))}
                    </div>
                    {entry.stored.map((text) => (
                      <div className={cls(styles, 'refine-note')} key={text}>
                        <span>{materialsLabel}</span>
                        <span>{text}</span>
                      </div>
                    ))}
                  </div>
                ))
              : null}
            {readout.materialText.map((text) => (
              <div className={cls(styles, 'refine-note')} key={text}>
                <span>{materialsLabel}</span>
                <span>{text}</span>
              </div>
            ))}
          </>
        ) : null}
        {readout.alternatives.map((alternative) => (
          <div key={`${alternative.label}-${alternative.stored.join('|')}`}>
            <div className={cls(styles, 'refine-or')}>{orLabel}</div>
            <div className={cls(styles, 'refine-chips is-alt')}>
              {alternative.label ? <span className={cls(styles, 'refine-alt-label')}>{alternative.label}</span> : null}
              {alternative.chips.map((chip) => (
                <RefinementMaterialChip key={`${chip.quantity}-${chip.name}`} chip={chip} materialItemId={materialItemId} />
              ))}
              {alternative.stored.map((text) => (
                <span className={cls(styles, 'refine-stat is-stored')} key={text}>
                  {text}
                </span>
              ))}
            </div>
          </div>
        ))}
        {readout.priceSilver != null || readout.price ? (
          <div className={cls(styles, 'refine-price')}>
            <span>{readout.priceLabel}</span>
            <span>
              {readout.priceSilver != null ? (
                <Price copper={readout.priceSilver} assetBaseUrl={assetBaseUrl} />
              ) : (
                readout.price
              )}
            </span>
          </div>
        ) : null}
        {readout.notes.map((note) => (
          <div className={cls(styles, 'refine-note')} key={`${note.label}-${note.text}`}>
            <span>{note.label}</span>
            <span>{note.text}</span>
          </div>
        ))}
        {(leftoverNotes ?? leftover.map((text) => ({ label: '', text }))).map((note) => (
          <div className={cls(styles, 'refine-note')} key={`leftover-${note.text}`}>
            {note.label ? <span>{note.label}</span> : null}
            <span>{note.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function RefinementSingle({
  title,
  label,
  lines,
  priceLabel,
  priceSilver,
  priceText,
  assetBaseUrl,
}: {
  title: string
  label: string
  lines: string[]
  priceLabel?: string
  priceSilver?: number | null
  priceText?: string | null
  assetBaseUrl?: string
}) {
  return (
    <div className={cls(styles, 'refine-gauge')}>
      <div className={cls(styles, 'refine-gauge-head')}>
        <h3>{title}</h3>
      </div>
      <div className={cls(styles, 'refine-readout')}>
        <div className={cls(styles, 'refine-readout-title')}>
          <b>{label}</b>
        </div>
        <div className={cls(styles, 'refine-stats')}>
          {lines.map((line) => (
            <span className={cls(styles, 'refine-stat')} key={line}>
              {line}
            </span>
          ))}
        </div>
        {priceSilver != null || priceText ? (
          <div className={cls(styles, 'refine-price')}>
            <span>{priceLabel ?? 'Price'}</span>
            <span>
              {priceSilver != null && assetBaseUrl != null ? (
                <Price copper={priceSilver} assetBaseUrl={assetBaseUrl} />
              ) : (
                priceText
              )}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
