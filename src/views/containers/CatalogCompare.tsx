import { useState } from 'react'
import { cls, clsAllowGlobal } from '../cls.ts'
import styles from './CatalogCompare.module.scss'
import { CompareDialog } from '../components/CompareDialog.tsx'
import { CompareMetricsBoard } from '../components/CompareMetricsBoard.tsx'
import { RadarChart } from '../components/RadarChart.tsx'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { buildMetricComparison } from '../../molecules/catalog/compareItems.ts'
import { buildRadarComparison, seriesColor } from '../../molecules/catalog/compareRadar.ts'
import {
  buildRadarScaleTooltipCopy,
  directionToCue,
  presentCompareMetricBoard,
} from '../../molecules/item/statPresentation.ts'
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
  const radarScaleHelp =
    radar.axes.length > 0 || radar.omitted.length > 0
      ? buildRadarScaleTooltipCopy(radar.axes, radar.omitted, CATALOG_COPY.radarScale, CATALOG_COPY.radarOmitted)
      : undefined

  const cuesByItemAndKey = Object.fromEntries(
    items.map((item, index) => [
      item.id,
      Object.fromEntries(
        model.rows
          .filter((row) => !row.key.startsWith('effect-'))
          .flatMap((row) => {
            const cell = row.cells[index]
            if (!cell?.mark) return []
            const cue = directionToCue(cell.direction, cell.mark)
            return cue ? [[row.key, cue]] : []
          }),
      ),
    ]),
  )

  const compareMetricGroups = presentCompareMetricBoard(
    items.map((item) => ({ itemId: item.id, metrics: item.metrics })),
    metricsByKey,
    cuesByItemAndKey,
  )

  const traitRows = model.rows
    .filter((row) => row.key.startsWith('effect-'))
    .map((row) => ({
      key: row.key,
      label: row.label,
      cells: items.map((item, index) => ({
        itemId: item.id,
        text: row.cells[index]?.text ?? '—',
      })),
    }))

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
        className={cls(
          styles,
          'compare-layout',
          mode === 'cards' ? 'is-cards' : 'is-diff',
          mode === 'diff' && items.length === 2 && 'is-pair',
          mode === 'cards' && items.length >= 3 && 'is-triple',
        )}
      >
        <RadarChart
          title={CATALOG_COPY.radarTitle}
          axes={radar.axes}
          series={radar.series.map((entry, index) => ({
            ...entry,
            color: seriesColor(index),
          }))}
          emptyText={CATALOG_COPY.radarEmpty}
          scaleHelpTip={radarScaleHelp}
        />
        {mode === 'cards' ? (
          <div className={cls(styles, 'compare-cards')}>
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
                <article
                  key={item.id}
                  className={clsAllowGlobal(styles, 'compare-card', rarityClass(item.rarity))}
                >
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
                    surface="embedded"
                    compareCompact
                  />
                </article>
              )
            })}
          </div>
        ) : (
          <CompareMetricsBoard
            title={CATALOG_COPY.compareDiff}
            columns={model.columns}
            groups={compareMetricGroups}
            traits={traitRows}
            assetBaseUrl={assetBaseUrl}
            emptyText={CATALOG_COPY.compareEmpty}
          />
        )}
      </div>
    </CompareDialog>
  )
}
