import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { cls } from '../cls.ts'
import styles from './CurrencyConversionSection.module.scss'
import { Price } from './Price.tsx'

/** Stored conversion rule with coin glyphs before amounts (100 copper = 1 silver). */
export function CurrencyConversionSection({ assetBaseUrl }: { assetBaseUrl: string }) {
  return (
    <>
      <h3>{CATALOG_COPY.currencyConversion}</h3>
      <p className={cls(styles, 'tooltip-note currency-conversion-line')}>
        <Price assetBaseUrl={assetBaseUrl} literal={{ unit: 'copper', amount: '100' }} />
        <span className={cls(styles, 'currency-conversion-eq')}> = </span>
        <Price assetBaseUrl={assetBaseUrl} literal={{ unit: 'silver', amount: '1' }} />
      </p>
    </>
  )
}