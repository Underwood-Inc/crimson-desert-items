import { useId, useRef, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react'
import { cls, joinClasses } from '../cls.ts'
import styles from './RefinementGauge.module.scss'
import type { RefinementCurve, RefinementLevelView, RefinementNote } from '../../molecules/catalog/refinementView.ts'
import { buildLevelPaths } from '../../molecules/catalog/refinementPathPresentation.ts'
import type { RefinementPathCopy } from '../../molecules/catalog/refinementPathPresentation.ts'
import { RefinementPathOptions } from './RefinementPathOptions.tsx'
import { RefinementSparkline } from './RefinementSparkline.tsx'
import { presentRefinementStats } from '../../molecules/item/statPresentation.ts'
import { ItemStatsDisplay } from './ItemStatsDisplay.tsx'
import { Price } from './Price.tsx'

export interface RefinementGaugeProps {
  title: string
  interactive: boolean
  /** When true, omit the section h3 (outer accordion supplies the title). */
  suppressSectionTitle?: boolean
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
  alternativesHeading: string
  pathCopy: RefinementPathCopy
  reachedFromLabel: string
  altMarkerLabel: string
  artifactMarkerLabel: string
  onLevelChange?: (level: number) => void
  materialItemId?: (name: string) => string | null
  assetBaseUrl: string
}

function levelFromClientX(clientX: number, rect: DOMRect, minLevel: number, maxLevel: number): number {
  const span = Math.max(1, maxLevel - minLevel)
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
  return Math.min(maxLevel, Math.max(minLevel, Math.round(minLevel + ratio * span)))
}

export function RefinementGauge({
  title,
  interactive,
  suppressSectionTitle = false,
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
  orLabel: _orLabel,
  alternativesHeading,
  pathCopy,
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

  const levelPaths = buildLevelPaths(readout, pathCopy)
  const filteredLeftover = (leftoverNotes ?? leftover.map((text) => ({ label: '', text }))).filter(
    (note) => !/^fusion$/i.test(note.text.trim()),
  )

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

  return (
    <div className={cls(styles, compact ? 'refine-gauge is-compact' : 'refine-gauge')}>
      <div
        className={joinClasses(
          cls(styles, 'refine-gauge-head'),
          suppressSectionTitle ? cls(styles, 'refine-gauge-head--no-title') : null,
        )}
      >
        {suppressSectionTitle ? null : <h3 id={labelId}>{title}</h3>}
        <span
          id={suppressSectionTitle ? labelId : undefined}
          className={cls(styles, 'refine-gauge-range')}
        >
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
        const index = Math.min(curve.values.length - 1, Math.max(0, level - minLevel))
        const selected = curve.values[index]
        return (
          <div className={cls(styles, curve.price ? 'refine-lane is-price' : 'refine-lane')} key={curve.label}>
            <div className={cls(styles, 'refine-lane-name')}>{curve.label}</div>
            <RefinementSparkline
              values={curve.values}
              levelIndex={index}
              minLevel={minLevel}
              maxLevel={maxLevel}
              price={curve.price}
              interactive={interactive}
              onLevelPick={setLevel}
            />
            <div className={cls(styles, 'refine-lane-range')}>{curve.range}</div>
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
        {levelPaths.primary ||
        levelPaths.alternateMaterialSets.length > 0 ||
        levelPaths.duplicateGearOptions.length > 0 ||
        levelPaths.otherOptions.length > 0 ? (
          <>
            <div className={cls(styles, 'refine-label')}>{materialsLabel}</div>
            <RefinementPathOptions
              primary={levelPaths.primary}
              alternateMaterialSets={levelPaths.alternateMaterialSets}
              duplicateGearOptions={levelPaths.duplicateGearOptions}
              otherOptions={levelPaths.otherOptions}
              alternativesHeading={alternativesHeading}
              materialItemId={materialItemId}
            />
          </>
        ) : null}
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
        {filteredLeftover.map((note) => (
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
  suppressSectionTitle = false,
}: {
  title: string
  label: string
  lines: string[]
  priceLabel?: string
  priceSilver?: number | null
  priceText?: string | null
  assetBaseUrl?: string
  suppressSectionTitle?: boolean
}) {
  return (
    <div className={cls(styles, 'refine-gauge')}>
      {suppressSectionTitle ? null : (
        <div className={cls(styles, 'refine-gauge-head')}>
          <h3>{title}</h3>
        </div>
      )}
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
