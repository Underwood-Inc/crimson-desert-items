export type CompareTone = 'better' | 'worse' | 'same' | 'missing' | 'neutral'

export interface CompareTableColumn {
  id: string
  label: string
  active?: boolean
}

import type { ReactNode } from 'react'
import { PriceCopy } from './Price.tsx'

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
  assetBaseUrl,
}: CompareTableProps) {
  return (
    <section className="compare-panel">
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p>{emptyText}</p>
      ) : (
        <div className="compare-scroll">
          <table className="compare-table">
            <thead>
              <tr>
                <th>{metricLabel}</th>
                {columns.map((column) => (
                  <th key={column.id} className={column.active ? 'is-active' : undefined}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th>{assetBaseUrl ? <PriceCopy text={row.label} assetBaseUrl={assetBaseUrl} /> : row.label}</th>
                  {row.cells.map((cell, index) => (
                    <td
                      key={`${row.key}-${columns[index]?.id ?? index}`}
                      className={`compare-${cell.direction && cell.direction !== 'none' ? cell.direction : cell.tone}${columns[index]?.active ? ' is-active' : ''}`}
                    >
                      {cell.mark ? <span className="metric-mark">{cell.mark}</span> : null}
                      {cell.node ?? cell.text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
