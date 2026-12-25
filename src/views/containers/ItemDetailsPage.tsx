import { cls } from '../cls.ts'
import styles from './ItemDetailsPage.module.scss'
import { CatalogDetail } from './CatalogDetail.tsx'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { useDetailTooltip } from '../tooltip/DetailTooltipHost.tsx'

export interface ItemDetailsPageProps {
  item: ItemRecord
  metricsByKey: Map<string, MetricDefinition>
  categoryImages: Record<string, string | null>
  assetBaseUrl: string
  scrapedVendorQuotes: ScrapedPriceQuote[]
  sellerReadableShops: ReadonlyMap<string, string>
  vendorShopAliases: ReadonlyMap<string, string>
  materialIcon: (name: string) => string | null
  materialItemId: (name: string) => string | null
  onBack: () => void
}

export function ItemDetailsPage({
  item,
  metricsByKey,
  categoryImages,
  assetBaseUrl,
  scrapedVendorQuotes,
  sellerReadableShops,
  vendorShopAliases,
  materialIcon,
  materialItemId,
  onBack,
}: ItemDetailsPageProps) {
  const tooltip = useDetailTooltip()
  const categoryImageUrl = iconUrl(categoryImages[item.category] ?? null, assetBaseUrl)

  return (
    <main className={cls(styles, 'item-details-page')}>
      <header className={cls(styles, 'item-details-page__header')}>
        <button type="button" className={cls(styles, 'item-details-page__back')} onClick={onBack}>
          {CATALOG_COPY.backToCatalog}
        </button>
        <div className={cls(styles, 'item-details-page__actions')}>
          <button
            type="button"
            className={cls(styles, 'item-details-page__action')}
            aria-label={CATALOG_COPY.pinItem}
            title={CATALOG_COPY.pinItem}
            onClick={(event) => tooltip.togglePinned(item.id, event.currentTarget)}
          >
            {CATALOG_COPY.pinItem}
          </button>
        </div>
      </header>
      <div
        className={[cls(styles, 'item-details-page__body'), 'catalog-detail', 'item-detail-panel'].join(' ')}
        data-item-details-body=""
      >
        <CatalogDetail
          item={item}
          metricsByKey={metricsByKey}
          categoryImageUrl={categoryImageUrl}
          surface="embedded"
          refinementScrub
          showRefinementPathOverview
          materialIcon={materialIcon}
          materialItemId={materialItemId}
          assetBaseUrl={assetBaseUrl}
          scrapedVendorQuotes={scrapedVendorQuotes}
          sellerReadableShops={sellerReadableShops}
          vendorShopAliases={vendorShopAliases}
        />
      </div>
    </main>
  )
}