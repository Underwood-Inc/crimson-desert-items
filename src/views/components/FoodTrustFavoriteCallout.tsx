import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { formatIntegerForDisplay } from '../../molecules/catalog/presentationCopy.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { cls, joinClasses } from '../cls.ts'
import { CatalogItemAnchor } from './CatalogItemAnchor.tsx'
import detailTableStyles from './DetailEntryTable.module.scss'
import styles from './FoodTrustFavoriteCallout.module.scss'
import { SearchHighlightedText } from './SearchHighlightedText.tsx'
import { ThumbLabel } from './ThumbLabel.tsx'

export interface FoodTrustFavoriteCalloutProps {
  name: string
  points: number
  assetBaseUrl: string
  materialItemId?: (name: string) => string | null
  materialIcon?: (name: string) => string | null
}

export function FoodTrustFavoriteCallout({
  name,
  points,
  assetBaseUrl,
  materialItemId,
  materialIcon,
}: FoodTrustFavoriteCalloutProps) {
  const itemId = materialItemId?.(name) ?? null
  const iconPath = materialIcon?.(name) ?? null
  const imageUrl = iconPath ? iconUrl(iconPath, assetBaseUrl) : null
  const pointsLabel = `+${formatIntegerForDisplay(points)}`

  return (
    <div className={cls(styles, 'food-trust-favorite')}>
      <span className={cls(styles, 'food-trust-favorite__label')}>{CATALOG_COPY.foodTrustFavoriteLabel}</span>
      <div className={cls(styles, 'food-trust-favorite__body')}>
        <CatalogItemAnchor itemId={itemId}>
          <ThumbLabel text={name} imageUrl={imageUrl} highlightSearch />
        </CatalogItemAnchor>
        <span
          className={joinClasses(
            cls(detailTableStyles, 'detail-entry-table__chance-badge'),
            cls(styles, 'food-trust-favorite__points'),
          )}
        >
          <SearchHighlightedText text={pointsLabel} />
        </span>
      </div>
    </div>
  )
}