import { useEffect, useMemo, useState } from 'react'
import { FilterBar } from './components/FilterBar.tsx'
import { ItemList } from './components/ItemList.tsx'
import { buildListRows, DEFAULT_QUERY } from './data/queryItems.ts'
import type { CatalogMeta, ItemQuery, MetricDefinition } from './data/types.ts'
import type { ItemCatalog } from './db/itemCatalog.ts'
import { openItemCatalog } from './db/openSqlite.ts'
import { ItemTooltipHost } from './tooltip/ItemTooltipHost.tsx'
import './styles/app.css'

export default function App() {
  const [catalog, setCatalog] = useState<ItemCatalog | null>(null)
  const [meta, setMeta] = useState<CatalogMeta | null>(null)
  const [metrics, setMetrics] = useState<MetricDefinition[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState<ItemQuery>(DEFAULT_QUERY)

  useEffect(() => {
    let cancelled = false
    openItemCatalog()
      .then((opened) => {
        if (cancelled) return
        setCatalog(opened)
        setMeta(opened.getMeta())
        setMetrics(opened.listMetrics())
        setCategories(opened.listCategories())
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setError(cause instanceof Error ? cause.message : 'Failed to open the SQLite database.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const metricsByKey = useMemo(() => {
    return new Map(metrics.map((metric) => [metric.key, metric]))
  }, [metrics])

  const subcategories = useMemo(() => {
    if (!catalog) return []
    return catalog.listSubcategories(query.category)
  }, [catalog, query.category])

  const rows = useMemo(() => {
    if (!catalog) return []
    return buildListRows(catalog.queryList(query), query)
  }, [catalog, query])

  const visibleCount = rows.filter((row) => row.kind === 'item').length
  const selectedMetric = query.metricKey ? metricsByKey.get(query.metricKey) : undefined
  const rarities = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']

  const updateQuery = (patch: Partial<ItemQuery>) => {
    setQuery((current) => ({ ...current, ...patch }))
  }

  if (error) {
    return <div className="status-panel">{error}</div>
  }

  if (!catalog || !meta) {
    return <div className="status-panel">Opening SQLite database…</div>
  }

  return (
    <ItemTooltipHost
      metricsByKey={metricsByKey}
      loadItem={(itemId) => catalog.getItemDetail(itemId)}
    >
      <div className="app-shell">
        <header className="app-header">
          <div>
            <h1>Crimson Desert Items</h1>
            <p>Browse, filter, and rank the full item database.</p>
          </div>
          <div className="header-stats">
            {meta.itemCount.toLocaleString('en-US')} items · {metrics.length} metrics
          </div>
        </header>
        <FilterBar
          query={query}
          categories={categories}
          subcategories={subcategories}
          rarities={rarities}
          metrics={metrics}
          onChange={updateQuery}
        />
        <div className="results-bar">
          <span>
            Showing {visibleCount.toLocaleString('en-US')} of {meta.itemCount.toLocaleString('en-US')}
            {query.bestInSlot && selectedMetric
              ? ` · Best in slot by ${selectedMetric.label} (${query.valueSource === 'max' ? 'max refined' : 'base'})`
              : ''}
          </span>
          <span>Hover, focus, or tap an item for details.</span>
        </div>
        <ItemList rows={rows} metric={selectedMetric} valueSource={query.valueSource} />
      </div>
    </ItemTooltipHost>
  )
}
