export type CompareTone = 'better' | 'worse' | 'same' | 'missing' | 'neutral'

export interface CompareTableColumn {
  id: string
  label: string
  active?: boolean
}

import type { ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './CompareTable.module.scss'
import { compareTableSpecs } from '../../molecules/ui/tableColumnPresets.ts'
import { ResizableHtmlTable, ResizableHtmlTh } from './ResizableHtmlTable.tsx'

export interface CompareTableCell {
  text: string
  node?: ReactNode
  tone: CompareTone
  direction?: 'up' | 'down' | 'same' | 'mixed' | 'none'
  mark?: string
}

export interface CompareTableRow {
  key: string
  label: string
  cells: CompareTableCell[]
}

export interface CompareTableProps {
  title: string
  metricLabel: string
  columns: CompareTableColumn[]
  rows: CompareTableRow[]
  emptyText: string
  assetBaseUrl?: string
}

export function CompareTable({
  title,
  metricLabel,
  columns,
  rows,
  emptyText,
}: CompareTableProps) {
  const columnIds = columns.map((column) => column.id)
  const resizeSpecs = compareTableSpecs(columnIds, metricLabel)

  return (
    <section className={cls(styles, 'compare-panel')}>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p>{emptyText}</p>
      ) : (
        <ResizableHtmlTable
          tableId="compare-metrics"
          layoutKey={`cols-${columns.length}`}
          className={cls(styles, 'compare-table')}
          columns={resizeSpecs}
          scrollClassName={cls(styles, 'compare-scroll')}
          renderHead={({ resizeHandleProps }) => (
            <tr>
              <ResizableHtmlTh resizeHandle={resizeHandleProps(0)}>{metricLabel}</ResizableHtmlTh>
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
            rows.map((row) => (
              <tr key={row.key}>
                <th>{row.label}</th>
                {row.cells.map((cell, index) => (
                  <td
                    key={`${row.key}-${columns[index]?.id ?? index}`}
                    className={cls(
                      styles,
                      `compare-${cell.direction && cell.direction !== 'none' ? cell.direction : cell.tone}`,
                      columns[index]?.active && 'is-active',
                    )}
                  >
                    {cell.mark ? <span className={cls(styles, 'metric-mark')}>{cell.mark}</span> : null}
                    {cell.node ?? cell.text}
                  </td>
                ))}
              </tr>
            ))
          }
        />
      )}
    </section>
  )
}