import { useEffect, useMemo, useState } from 'react'
import { AppHeader } from './components/AppHeader.tsx'
import { DrillBar } from './components/DrillBar.tsx'
import { InstallButton } from './components/InstallButton.tsx'
import { StatusMessage } from './components/StatusMessage.tsx'
import { SummaryPanel } from './components/SummaryPanel.tsx'
import { CatalogCompare } from './containers/CatalogCompare.tsx'
import { CatalogDetail } from './containers/CatalogDetail.tsx'
import { CatalogFilters } from './containers/CatalogFilters.tsx'
import { CatalogGroups, slotImageKey } from './containers/CatalogGroups.tsx'
import { CatalogTable } from './containers/CatalogTable.tsx'
import {
  bestInSlotSuffix,
  CATALOG_COPY,
  catalogStats,
  showingCount,
} from './data/catalogCopy.ts'
import { categoryLabel, iconUrl, slotGroupLabel } from './data/format.ts'
import {
  buildListRows,
  buildResultSummary,
  DEFAULT_QUERY,
  drillLevel,
  EMPTY_DRILL,
  scopeItems,
  summarizeGroups,
} from './data/queryItems.ts'
import type {
  CatalogMeta,
  DrillPath,
  ItemQuery,
  MetricDefinition,
  SortKey,
} from './data/types.ts'
import type { ItemCatalog } from './db/itemCatalog.ts'
import { openItemCatalog } from './db/openSqlite.ts'
import { canPromptInstall, promptInstall, subscribeInstallPrompt } from './pwa/installPrompt.ts'
import { DetailTooltipHost } from './tooltip/DetailTooltipHost.tsx'
import './styles/app.css'

export default function App() {
  const [catalog, setCatalog] = useState<ItemCatalog | null>(null)
  const [meta, setMeta] = useState<CatalogMeta | null>(null)
  const [metrics, setMetrics] = useState<MetricDefinition[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [categoryImages, setCategoryImages] = useState<Record<string, string | null>>({})
  const [slotImages, setSlotImages] = useState<Record<string, string | null>>({})
  const [itemTypeImages, setItemTypeImages] = useState<Record<string, string | null>>({})
  const [metricScales, setMetricScales] = useState<Record<string, { max: number | null }>>({})
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState<ItemQuery>(DEFAULT_QUERY)
  const [drill, setDrill] = useState<DrillPath>(EMPTY_DRILL)
  const [installAvailable, setInstallAvailable] = useState(false)

  useEffect(() => {
    const sync = () => setInstallAvailable(canPromptInstall())
    sync()
    return subscribeInstallPrompt(sync)
  }, [])

  useEffect(() => {
    let cancelled = false
    openItemCatalog()
      .then((opened) => {
        if (cancelled) return
        setCatalog(opened)
        setMeta(opened.getMeta())
        setMetrics(opened.listMetrics())
        setCategories(opened.listCategories())
        setCategoryImages(opened.listCategoryIcons())
        setSlotImages(opened.listSlotIcons())
        setItemTypeImages(opened.listItemTypeIcons())
        setMetricScales(opened.listMetricScales())
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setError(cause instanceof Error ? cause.message : CATALOG_COPY.openFailed)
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

  const filteredItems = useMemo(() => {
    if (!catalog) return []
    return catalog.queryList({ ...query, bestInSlot: false })
  }, [catalog, query])

  const listedItems = useMemo(() => {
    if (!catalog) return []
    if (query.bestInSlot) return catalog.queryList(query)
    return scopeItems(filteredItems, drill)
  }, [catalog, query, filteredItems, drill])

  const level = query.bestInSlot ? 'items' : drillLevel(drill)
  const groups = level === 'items' ? [] : summarizeGroups(listedItems, level)
  const rows = useMemo(() => {
    if (level !== 'items') return []
    return buildListRows(listedItems, query)
  }, [level, listedItems, query])

  const selectedMetric = query.metricKey ? metricsByKey.get(query.metricKey) : undefined
  const withMetric = query.metricKey
    ? filteredItems.filter((item) => item.metrics[query.metricKey] != null).length
    : 0
  const slotGroupCount = new Set(listedItems.map((item) => item.slotLabel)).size
  const summaryLines = buildResultSummary({
    catalogCount: meta?.itemCount ?? 0,
    matchedFilters: filteredItems.length,
    listed: query.bestInSlot || level === 'items' ? listedItems.length : filteredItems.length,
    withMetric,
    metricLabel: selectedMetric?.label ?? null,
    valueSourceLabel: query.valueSource === 'max' ? 'max refined' : 'base',
    bestInSlot: query.bestInSlot,
    groupBySlot: query.groupBySlot,
    slotGroupCount,
  })

  const updateQuery = (patch: Partial<ItemQuery>) => {
    setQuery((current) => ({ ...current, ...patch }))
    if (
      patch.search !== undefined ||
      patch.category !== undefined ||
      patch.subcategory !== undefined ||
      patch.rarity !== undefined ||
      patch.character !== undefined ||
      patch.dlc !== undefined ||
      patch.quest !== undefined ||
      patch.acquisitionStatus !== undefined
    ) {
      setDrill(EMPTY_DRILL)
    }
  }

  const sortBy = (sortKey: SortKey) => {
    setQuery((current) => {
      const same = current.sortKey === sortKey
      const metric = metricsByKey.has(sortKey)
      return {
        ...current,
        sortKey,
        sortDirection: same ? (current.sortDirection === 'asc' ? 'desc' : 'asc') : 'asc',
        metricKey: metric ? sortKey : current.metricKey,
        bestInSlot: false,
      }
    })
  }

  if (error) {
    return <StatusMessage text={error} />
  }

  if (!catalog || !meta) {
    return <StatusMessage text={CATALOG_COPY.opening} />
  }

  const visibleCount =
    query.bestInSlot || level === 'items' ? listedItems.length : filteredItems.length
  const countText = showingCount(
    visibleCount,
    meta.itemCount,
    query.bestInSlot && selectedMetric
      ? bestInSlotSuffix(selectedMetric.label, query.valueSource)
      : '',
  )

  const clearFilters = () => {
    setQuery(DEFAULT_QUERY)
    setDrill(EMPTY_DRILL)
  }

  return (
    <DetailTooltipHost
      loadingText={CATALOG_COPY.loadingDetail}
      pinLabel={CATALOG_COPY.pinTooltip}
      unpinLabel={CATALOG_COPY.unpinTooltip}
      dragLabel={CATALOG_COPY.dragTooltip}
      compareLabel={CATALOG_COPY.compareTooltip}
      exitCompareLabel={CATALOG_COPY.exitCompare}
      maxPins={3}
      pinLimitText={CATALOG_COPY.pinLimit}
      loadDetail={(itemId) => catalog.getItemDetail(itemId)}
      renderDetail={(item, view) => (
        <CatalogDetail
          item={item}
          metricsByKey={metricsByKey}
          categoryImageUrl={iconUrl(categoryImages[item.category] ?? null)}
          refinementScrub={Boolean(view?.scrubbable)}
          materialIcon={(name) => catalog.iconForName(name)}
        />
      )}
      renderCompare={(items, close) => (
        <CatalogCompare
          open
          items={items}
          activeId={items[0]?.id ?? ''}
          metricsByKey={metricsByKey}
          categoryImages={categoryImages}
          metricScales={metricScales}
          materialIcon={(name) => catalog.iconForName(name)}
          onClose={close}
        />
      )}
    >
      <div className="app-shell">
        <AppHeader
          title={CATALOG_COPY.title}
          subtitle={CATALOG_COPY.subtitle}
          stats={catalogStats(meta.itemCount, metrics.length)}
          action={
            installAvailable ? (
              <InstallButton
                label={CATALOG_COPY.installApp}
                onClick={() => {
                  void promptInstall()
                }}
              />
            ) : null
          }
        />
        <CatalogFilters
          query={query}
          categories={categories}
          subcategories={subcategories}
          categoryImages={categoryImages}
          metrics={metrics}
          onChange={updateQuery}
        />
        <SummaryPanel lines={summaryLines} />
        {level === 'items' ? (
          <>
            <DrillBar
              navLabel={CATALOG_COPY.groupNav}
              crumbs={[
                {
                  label: CATALOG_COPY.allCategories,
                  onClick: () => setDrill({ category: null, slot: null, itemType: null }),
                },
                ...(drill.category
                  ? [
                      {
                        label: categoryLabel(drill.category),
                        imageUrl: iconUrl(categoryImages[drill.category] ?? null),
                        missingImageText: categoryImages[drill.category]
                          ? undefined
                          : CATALOG_COPY.noCategoryImage,
                        onClick: () =>
                          setDrill({ category: drill.category, slot: null, itemType: null }),
                      },
                    ]
                  : []),
                ...(drill.category && drill.slot !== null
                  ? [
                      {
                        label: slotGroupLabel(drill.slot || null),
                        imageUrl: iconUrl(
                          slotImages[slotImageKey(drill.category, drill.slot || null)] ?? null,
                        ),
                        missingImageText: slotImages[slotImageKey(drill.category, drill.slot || null)]
                          ? undefined
                          : CATALOG_COPY.noCategoryImage,
                        onClick: () =>
                          setDrill({
                            category: drill.category,
                            slot: drill.slot,
                            itemType: null,
                          }),
                      },
                    ]
                  : []),
              ]}
            />
            <CatalogTable
              rows={rows}
              metric={selectedMetric}
              valueSource={query.valueSource}
              sortKey={query.sortKey}
              sortDirection={query.sortDirection}
              categoryImages={categoryImages}
              showAcquisition={
                listedItems.length > 0 &&
                listedItems.every((item) => item.petMountAcquisition != null)
              }
              onSort={sortBy}
              footerText={countText}
              hintText={CATALOG_COPY.hoverHint}
              search={query.search}
              onClearFilters={clearFilters}
            />
          </>
        ) : (
          <CatalogGroups
            level={level}
            groups={groups}
            drill={drill}
            categoryImages={categoryImages}
            slotImages={slotImages}
            itemTypeImages={itemTypeImages}
            onDrill={setDrill}
            footerText={countText}
            hintText={CATALOG_COPY.hoverHint}
            search={query.search}
            onClearFilters={clearFilters}
          />
        )}
      </div>
    </DetailTooltipHost>
  )
}
