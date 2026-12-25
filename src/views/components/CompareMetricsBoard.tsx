import type { CSSProperties } from 'react'
import type { CompareMetricBoardGroup } from '../../molecules/item/statPresentation.ts'
import { ItemStatValue } from './ItemStatsDisplay.tsx'

export interface CompareMetricsColumn {
  id: string
  label: string
  active?: boolean
}

export interface CompareTraitRow {
  key: string
  label: string
  cells: Array<{ itemId: string; text: string }>
}

export function CompareMetricsBoard({
  title,
  columns,
  groups,
  traits,
  assetBaseUrl,
  emptyText,
}: {
  title: string
  columns: CompareMetricsColumn[]
  groups: CompareMetricBoardGroup[]
  traits?: CompareTraitRow[]
  assetBaseUrl: string
  emptyText: string
}) {
  const hasTraits = (traits?.length ?? 0) > 0
  if (groups.length === 0 && !hasTraits) {
    return (
      <section className="compare-metrics-board">
        <h2>{title}</h2>
        <p>{emptyText}</p>
      </section>
    )
  }

  return (
    <section className="compare-metrics-board">
      <h2>{title}</h2>
      <div className="compare-metrics-scroll">
        {groups.map((group) => (
          <section className="item-stat-group compare-metric-group" key={group.key}>
            {group.label ? <h3 className="item-stat-group-label">{group.label}</h3> : null}
            <div
              className="compare-metric-grid"
              style={{ '--compare-cols': String(columns.length) } as CSSProperties}
            >
              <div className="compare-metric-head compare-metric-head-label" aria-hidden="true">
                Metric
              </div>
              {columns.map((column) => (
                <div
                  key={column.id}
                  className={['compare-metric-head', column.active ? 'is-active' : ''].filter(Boolean).join(' ')}
                >
                  {column.label}
                </div>
              ))}
              {group.rows.map((row) => {
                const cells = row.cells ?? []
                return (
                  <div className="compare-metric-row" key={row.id}>
                    <div
                      className={['compare-metric-label', row.isPrimary ? 'is-primary' : ''].filter(Boolean).join(' ')}
                    >
                      {row.label}
                    </div>
                    {columns.map((column) => {
                      const cell = cells.find((entry) => entry.itemId === column.id)
                      return (
                        <div
                          key={`${row.id}-${column.id}`}
                          className={['compare-metric-cell', column.active ? 'is-active' : ''].filter(Boolean).join(' ')}
                        >
                          {cell ? (
                            <ItemStatValue value={cell.value} assetBaseUrl={assetBaseUrl} cue={cell.cue} />
                          ) : (
                            <span className="item-stat-figure">—</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        {hasTraits ? (
          <section className="item-stat-group compare-trait-group">
            <h3 className="item-stat-group-label">Effects & traits</h3>
            <div
              className="compare-metric-grid"
              style={{ '--compare-cols': String(columns.length) } as CSSProperties}
            >
              <div className="compare-metric-head compare-metric-head-label" aria-hidden="true">
                Trait
              </div>
              {columns.map((column) => (
                <div key={column.id} className="compare-metric-head">
                  {column.label}
                </div>
              ))}
              {traits!.map((row) => (
                <div className="compare-metric-row is-trait" key={row.key}>
                  <div className="compare-metric-label">{row.label}</div>
                  {columns.map((column) => {
                    const cell = row.cells.find((entry) => entry.itemId === column.id)
                    return (
                      <div key={`${row.key}-${column.id}`} className="compare-metric-cell">
                        <span className="item-stat-trait">{cell?.text ?? '—'}</span>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </section>
  )
}