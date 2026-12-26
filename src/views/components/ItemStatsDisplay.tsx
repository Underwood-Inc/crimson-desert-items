import type { ReactNode } from 'react'
import { cls, joinClasses } from '../cls.ts'
import styles from './ItemStatsDisplay.module.scss'
import type {
  PresentedStatGroup,
  PresentedStatRow,
  PresentedStatValue,
  StatCue,
} from '../../molecules/item/statPresentation.ts'
import { MetricPrice, Price } from './Price.tsx'
import { SearchHighlightedText } from './SearchHighlightedText.tsx'

function StatCueMark({ cue }: { cue: StatCue }) {
  return (
    <span className={cls(styles, `item-stat-cue is-${cue.tone}`)} aria-hidden="true">
      {cue.mark}
    </span>
  )
}

function ValueFigure({
  value,
  assetBaseUrl,
  part,
}: {
  value: PresentedStatValue
  assetBaseUrl: string
  part: 'single' | 'base' | 'max'
}) {
  const numeric =
    part === 'base' ? value.baseNumeric : part === 'max' ? value.maxNumeric : value.maxNumeric ?? value.baseNumeric
  const text =
    part === 'single'
      ? value.singleText
      : part === 'base'
        ? value.baseText
        : value.maxText

  if (numeric != null && value.unit === 'silver') {
    return <MetricPrice value={numeric} unit="silver" assetBaseUrl={assetBaseUrl} />
  }
  return (
    <span className={cls(styles, 'item-stat-figure')}>
      <SearchHighlightedText text={text ?? ''} />
    </span>
  )
}

function StatDelta({
  value,
  assetBaseUrl,
}: {
  value: PresentedStatValue
  assetBaseUrl: string
}) {
  if (value.deltaNumeric == null || value.deltaNumeric === 0) return null
  if (value.unit === 'silver') {
    return (
      <span className={cls(styles, 'item-stat-delta')} aria-label={`Increase ${value.deltaText ?? ''}`}>
        <Price copper={value.deltaNumeric} assetBaseUrl={assetBaseUrl} sign="auto" />
      </span>
    )
  }
  if (!value.deltaText) return null
  return (
    <span className={cls(styles, 'item-stat-delta')} aria-label={`Increase ${value.deltaText}`}>
      <SearchHighlightedText text={value.deltaText} />
    </span>
  )
}

export function ItemStatValue({
  value,
  assetBaseUrl,
  refinementDelta,
  cue,
}: {
  value: PresentedStatValue
  assetBaseUrl: string
  refinementDelta?: string | null
  cue?: StatCue
}) {
  const range = value.display === 'range' && value.baseText !== value.maxText

  return (
    <span className={cls(styles, 'item-stat-value-wrap')}>
      {cue ? <StatCueMark cue={cue} /> : null}
      {range ? (
        <>
          <span className={cls(styles, 'item-stat-range')} aria-label={`${value.baseText} to ${value.maxText}`}>
            <ValueFigure value={value} assetBaseUrl={assetBaseUrl} part="base" />
            <span className={cls(styles, 'item-stat-arrow')} aria-hidden="true">
              →
            </span>
            <ValueFigure value={value} assetBaseUrl={assetBaseUrl} part="max" />
          </span>
          <StatDelta value={value} assetBaseUrl={assetBaseUrl} />
          {value.fillRatio != null ? (
            <span className={cls(styles, 'item-stat-scale')} aria-hidden="true">
              <span className={cls(styles, 'item-stat-scale-fill')} style={{ width: `${Math.round(value.fillRatio * 100)}%` }} />
            </span>
          ) : null}
        </>
      ) : (
        <ValueFigure value={value} assetBaseUrl={assetBaseUrl} part="single" />
      )}
      {refinementDelta ? (
        <span className={cls(styles, 'item-stat-refine-delta')}>
          <SearchHighlightedText text={refinementDelta} />
        </span>
      ) : null}
    </span>
  )
}

function StatRow({
  row,
  assetBaseUrl,
  valueSlot,
}: {
  row: PresentedStatRow
  assetBaseUrl: string
  valueSlot?: ReactNode
}) {
  return (
    <div
      className={cls(styles, 'item-stat-row', row.isPrimary && 'is-primary', row.kind === 'trait' && 'is-trait')}
    >
      <span className={cls(styles, 'item-stat-label')}>
        <SearchHighlightedText text={row.label} />
      </span>
      <span className={cls(styles, 'item-stat-value')}>
        {valueSlot ?? (
          <ItemStatValue
            value={row.value}
            assetBaseUrl={assetBaseUrl}
            refinementDelta={row.refinementDelta}
            cue={row.cue}
          />
        )}
      </span>
    </div>
  )
}

export function ItemStatsDisplay({
  groups,
  assetBaseUrl,
  className,
  prose,
}: {
  groups: PresentedStatGroup[]
  assetBaseUrl: string
  className?: string
  prose?: string[]
}) {
  if (groups.length === 0 && (!prose || prose.length === 0)) return null

  return (
    <div className={joinClasses(cls(styles, 'item-stats-display'), className)}>
      {groups.map((group) => (
        <section className={cls(styles, 'item-stat-group')} key={group.key}>
          {group.label ? (
            <h4 className={cls(styles, 'item-stat-group-label')}>
              <SearchHighlightedText text={group.label} />
            </h4>
          ) : null}
          <div className={cls(styles, 'item-stat-grid')}>
            {group.rows.map((row) => (
              <StatRow key={row.id} row={row} assetBaseUrl={assetBaseUrl} />
            ))}
          </div>
        </section>
      ))}
      {prose && prose.length > 0 ? (
        <div className={cls(styles, 'item-stat-prose')}>
          {prose.map((line) => (
            <p key={line}>
              <SearchHighlightedText text={line} />
            </p>
          ))}
        </div>
      ) : null}
    </div>
  )
}