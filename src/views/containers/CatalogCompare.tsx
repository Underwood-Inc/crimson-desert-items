import { useState } from 'react'
import { CompareDialog } from '../components/CompareDialog.tsx'
import { CompareTable } from '../components/CompareTable.tsx'
import { MetricPrice } from '../components/Price.tsx'
import { RadarChart } from '../components/RadarChart.tsx'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { buildMetricComparison } from '../../molecules/catalog/compareItems.ts'
import { buildRadarComparison, seriesColor } from '../../molecules/catalog/compareRadar.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { rarityClass } from '../../molecules/catalog/rarityClass.ts'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { CatalogDetail } from './CatalogDetail.tsx'

interface CatalogCompareProps {
  open: boolean
  items: ItemRecord[]
  activeId: string
  metricsByKey: Map<string, MetricDefinition>
  categoryImages: Record<string, string | null>
  metricScales: Record<string, { max: number | null }>
  materialIcon?: (name: string) => string | null
  materialItemId?: (name: string) => string | null
  assetBaseUrl: string
  scrapedVendorQuotesForItem?: (itemId: string) => import('../../atoms/craftingCatalog.ts').ScrapedPriceQuote[]
  sellerReadableShops?: ReadonlyMap<string, string>
  vendorShopAliases?: ReadonlyMap<string, string>
  onClose: () => void
}

export function CatalogCompare({
  open,
  items,
  activeId,
  metricsByKey,
  categoryImages,
  metricScales,
  materialIcon,
  materialItemId,
  assetBaseUrl,
  scrapedVendorQuotesForItem,
  sellerReadableShops,
  vendorShopAliases,
  onClose,
}: CatalogCompareProps) {
  const [mode, setMode] = useState<'cards' | 'diff'>('cards')
  const [refinementLevel, setRefinementLevel] = useState(10)
  const model = buildMetricComparison(items, metricsByKey, activeId)
  const radar = buildRadarComparison(items, metricsByKey, metricScales)
  const scaleText =
    radar.axes.length > 0
      ? `${CATALOG_COPY.radarScale} ${radar.axes
          .map((axis) => `${axis.label} ${axis.max.toLocaleString('en-US')}`)
          .join('; ')}.`
      : undefined
  const omittedText =
    radar.omitted.length > 0
      ? `${CATALOG_COPY.radarOmitted} ${radar.omitted.map((entry) => entry.label).join(', ')}.`
      : undefined
  const radarNote = [scaleText, omittedText].filter(Boolean).join(' ') || undefined

  return (
    <CompareDialog
      open={open}
      title={CATALOG_COPY.compareTitle}
      closeLabel={CATALOG_COPY.closeCompare}
      cardsLabel={CATALOG_COPY.compareCards}
      diffLabel={CATALOG_COPY.compareDiff}
      mode={mode}
      onModeChange={setMode}
      onClose={onClose}
    >
      <div
        className={
          mode === 'cards'
            ? `compare-layout is-cards${items.length >= 3 ? ' is-triple' : ''}`
            : 'compare-layout is-diff'
        }
      >
        <RadarChart
          title={CATALOG_COPY.radarTitle}
          axes={radar.axes}
          series={radar.series.map((entry, index) => ({
            ...entry,
            color: seriesColor(index),
          }))}
          emptyText={CATALOG_COPY.radarEmpty}
          note={radarNote}
        />
        {mode === 'cards' ? (
          <div className="compare-cards">
            {items.map((item) => {
              const metricCues = Object.fromEntries(
                model.rows
                  .filter((row) => item.metrics[row.key] != null)
                  .flatMap((row) => {
                    const cell = row.cells[items.findIndex((entry) => entry.id === item.id)]
                    if (!cell || cell.direction === 'none' || !cell.mark) return []
                    return [[row.key, { mark: cell.mark, tone: cell.direction }]]
                  }),
              )
              return (
                <article key={item.id} className={`compare-card ${rarityClass(item.rarity)}`}>
                  <CatalogDetail
                    item={item}
                    metricsByKey={metricsByKey}
                    categoryImageUrl={iconUrl(categoryImages[item.category] ?? null, assetBaseUrl)}
                    metricCues={metricCues}
                    refinementScrub
                    refinementLevel={refinementLevel}
                    onRefinementLevelChange={setRefinementLevel}
                    materialIcon={materialIcon}
                    materialItemId={materialItemId}
                    assetBaseUrl={assetBaseUrl}
                    scrapedVendorQuotes={scrapedVendorQuotesForItem?.(item.id) ?? []}
                    sellerReadableShops={sellerReadableShops}
                    vendorShopAliases={vendorShopAliases}
                  />
                </article>
              )
            })}
          </div>
        ) : (
          <CompareTable
            title={CATALOG_COPY.compareDiff}
            metricLabel={CATALOG_COPY.metric}
            columns={model.columns}
            rows={model.rows.map((row) => ({
              ...row,
              cells: row.cells.map((cell) => ({
                ...cell,
                node:
                  cell.unit === 'silver' && cell.value != null ? (
                    <MetricPrice value={cell.value} unit="silver" assetBaseUrl={assetBaseUrl} />
                  ) : undefined,
              })),
            }))}
            emptyText={CATALOG_COPY.compareEmpty}
            assetBaseUrl={assetBaseUrl}
          />
        )}
      </div>
    </CompareDialog>
  )
}
