import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { PriceCoin } from './Price.tsx'

/** Stored conversion rule with coin glyphs before amounts (100 copper = 1 silver). */
export function CurrencyConversionSection({ assetBaseUrl }: { assetBaseUrl: string }) {
  return (
    <>
      <h3>{CATALOG_COPY.currencyConversion}</h3>
      <p className="tooltip-note currency-conversion-line">
        <bdi className="price">
          <PriceCoin unit="copper" assetBaseUrl={assetBaseUrl} />
          100
        </bdi>
        <span className="currency-conversion-eq"> = </span>
        <bdi className="price">
          <PriceCoin unit="silver" assetBaseUrl={assetBaseUrl} />
          1
        </bdi>
      </p>
    </>
  )
}