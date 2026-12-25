import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { formatRawCopperAmount, currencySrOnlyUnit } from '../../molecules/catalog/currency.ts'
import { cls } from '../cls.ts'
import detailStyles from './DetailCard.module.scss'
import styles from './CurrencyRawCopperValue.module.scss'
import priceStyles from './Price.module.scss'
import { PriceCoin } from './Price.tsx'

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
      <bdi className={cls(priceStyles, 'price')}>
        <PriceCoin unit="copper" assetBaseUrl={assetBaseUrl} />
        {formatRawCopperAmount(copper)}
        <span className="sr-only">{currencySrOnlyUnit('copper')}</span>
      </bdi>
    </p>
    </>
  )
}