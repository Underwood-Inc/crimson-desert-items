import { useVirtualizer } from '@tanstack/react-virtual'
import { useRef } from 'react'
import type { ListRow, MetricDefinition, MetricValueSource } from '../data/types.ts'
import { ItemRow } from './ItemRow.tsx'

interface ItemListProps {
  rows: ListRow[]
  metric: MetricDefinition | undefined
  valueSource: MetricValueSource
}

export function ItemList({ rows, metric, valueSource }: ItemListProps) {
  const parentRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => (rows[index]?.kind === 'group' ? 36 : 56),
    overscan: 16,
  })

  return (
    <div className="list-panel">
      <div className="list-header" role="row">
        <span />
        <span>Name</span>
        <span className="col-optional">Category</span>
        <span>Slot</span>
        <span className="col-optional">Rarity</span>
        <span className="col-optional">Usable by</span>
        <span>{metric ? metric.label : 'Metric'}</span>
        <span className="col-optional">Flags</span>
      </div>
      <div ref={parentRef} className="list-scroll" role="list">
        {rows.length === 0 ? (
          <div className="status-panel">No items match the current filters.</div>
        ) : (
          <div
            style={{
              height: virtualizer.getTotalSize(),
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index]
              if (!row) return null
              return (
                <div
                  key={row.id}
                  role="listitem"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {row.kind === 'group' ? (
                    <div className="group-row">
                      <span>{row.label}</span>
                      <span>{row.count} items</span>
                    </div>
                  ) : (
                    <ItemRow
                      item={row.item}
                      rank={row.rank}
                      metric={metric}
                      valueSource={valueSource}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
