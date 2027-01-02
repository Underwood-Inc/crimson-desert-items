import type { CompareMetricBoardGroup, CompareMetricBoardRow } from '../../molecules/item/statPresentation.ts'
import { cls } from '../cls.ts'
import styles from './CompareMetricsBoard.module.scss'
import { compareTableLayoutKey, compareTableSpecs } from '../../molecules/ui/tableColumnPresets.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { ItemStatValue } from './ItemStatsDisplay.tsx'
import { ResizableHtmlTable, ResizableHtmlTh } from './ResizableHtmlTable.tsx'

const COMPARE_NARROW_LAYOUT_QUERY = '(max-width: 899px)'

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

function CompareMetricsGroupTable({
  tableId,
  metricHeadLabel,
  groupLabel,
  columns,
  rows,
  assetBaseUrl,
  traitMode = false,
}: {
  tableId: string
  metricHeadLabel: string
  groupLabel: string | null
  columns: CompareMetricsColumn[]
  rows: Array<CompareMetricBoardRow | CompareTraitRow>
  assetBaseUrl: string
  traitMode?: boolean
}) {
  const narrowViewport = useMediaQuery(COMPARE_NARROW_LAYOUT_QUERY)
  const columnIds = columns.map((column) => column.id)
  const resizeSpecs = compareTableSpecs(columnIds, metricHeadLabel, { narrowViewport })
  const layoutKey = compareTableLayoutKey(columns.length, narrowViewport)

  return (
    <section className={cls(styles, 'item-stat-group compare-metric-group')}>
      {groupLabel ? <h3 className={cls(styles, 'item-stat-group-label')}>{groupLabel}</h3> : null}
      <ResizableHtmlTable
        tableId={tableId}
        layoutKey={layoutKey}
        className={cls(styles, 'compare-table compare-metrics-table')}
        columns={resizeSpecs}
        scrollClassName={cls(styles, 'compare-scroll')}
        fillContainer
        renderHead={({ resizeHandleProps }) => (
          <tr>
            <ResizableHtmlTh resizeHandle={resizeHandleProps(0)}>{metricHeadLabel}</ResizableHtmlTh>
            {columns.map((column, index) => (
              <ResizableHtmlTh
                key={column.id}
                className={column.active ? 'is-active' : undefined}
                resizeHandle={resizeHandleProps(index + 1)}
              >
                {column.label}
              </ResizableHtmlTh>
            ))}
          </tr>
        )}
        renderBody={() =>
          rows.map((row) => {
            if (traitMode) {
              const traitRow = row as CompareTraitRow
              return (
                <tr key={traitRow.key} className={cls(styles, 'is-trait')}>
                  <th>{traitRow.label}</th>
                  {columns.map((column) => {
                    const cell = traitRow.cells.find((entry) => entry.itemId === column.id)
                    return (
                      <td key={`${traitRow.key}-${column.id}`}>
                        <span className={cls(styles, 'item-stat-trait')}>{cell?.text ?? '—'}</span>
                      </td>
                    )
                  })}
                </tr>
              )
            }
            const metricRow = row as CompareMetricBoardRow
            const cells = metricRow.cells ?? []
            return (
              <tr key={metricRow.id}>
                <th className={cls(styles, metricRow.isPrimary && 'is-primary')}>{metricRow.label}</th>
                {columns.map((column) => {
                  const cell = cells.find((entry) => entry.itemId === column.id)
                  return (
                    <td
                      key={`${metricRow.id}-${column.id}`}
                      className={column.active ? 'is-active' : undefined}
                    >
                      {cell ? (
                        <ItemStatValue value={cell.value} assetBaseUrl={assetBaseUrl} cue={cell.cue} />
                      ) : (
                        <span className={cls(styles, 'item-stat-figure')}>—</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })
        }
      />
    </section>
  )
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
      <section className={cls(styles, 'compare-metrics-board')}>
        <h2>{title}</h2>
        <p>{emptyText}</p>
      </section>
    )
  }

  return (
    <section className={cls(styles, 'compare-metrics-board')}>
      <h2>{title}</h2>
      <div className={cls(styles, 'compare-metrics-scroll')}>
        {groups.map((group) => (
          <CompareMetricsGroupTable
            key={group.key}
            tableId={`compare-metrics-board-${group.key}`}
            metricHeadLabel="Metric"
            groupLabel={group.label}
            columns={columns}
            rows={group.rows}
            assetBaseUrl={assetBaseUrl}
          />
        ))}
        {hasTraits ? (
          <CompareMetricsGroupTable
            tableId="compare-metrics-board-traits"
            metricHeadLabel="Trait"
            groupLabel="Effects & traits"
            columns={columns}
            rows={traits!}
            assetBaseUrl={assetBaseUrl}
            traitMode
          />
        ) : null}
      </div>
    </section>
  )
}