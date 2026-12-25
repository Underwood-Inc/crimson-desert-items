import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { cls } from '../cls.ts'
import styles from './CurrencyConversionSection.module.scss'
import { PriceCoin } from './Price.tsx'

/** Stored conversion rule with coin glyphs before amounts (100 copper = 1 silver). */
export function CurrencyConversionSection({ assetBaseUrl }: { assetBaseUrl: string }) {
  return (
    <>
      <h3>{CATALOG_COPY.currencyConversion}</h3>
      <p className={cls(styles, 'tooltip-note currency-conversion-line')}>
        <bdi className={cls(styles, 'price')}>
          <PriceCoin unit="copper" assetBaseUrl={assetBaseUrl} />
          100
        </bdi>
        <span className={cls(styles, 'currency-conversion-eq')}> = </span>
        <bdi className={cls(styles, 'price')}>
          <PriceCoin unit="silver" assetBaseUrl={assetBaseUrl} />
          1
        </bdi>
      </p>
    </>
  )
}