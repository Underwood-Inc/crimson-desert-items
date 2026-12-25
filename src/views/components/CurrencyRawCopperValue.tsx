import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { cls } from '../cls.ts'
import detailStyles from './DetailCard.module.scss'
import styles from './CurrencyRawCopperValue.module.scss'
import { Price } from './Price.tsx'

/** Silver rich-tooltip row: stored copper integer with coin glyph (no conversion copy). */
export function CurrencyRawCopperValue({
  copper,
  assetBaseUrl,
}: {
  copper: number
  assetBaseUrl: string
}) {
  return (
    <>
      <h3>{CATALOG_COPY.currencyRawCopper}</h3>
      <p className={[cls(detailStyles, 'tooltip-note'), cls(styles, 'currency-raw-copper')].join(' ')}>
        <Price copper={copper} assetBaseUrl={assetBaseUrl} rawCopper />
      </p>
    </>
  )
}