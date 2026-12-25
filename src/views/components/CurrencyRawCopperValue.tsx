import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { formatRawCopperAmount, currencySrOnlyUnit } from '../../molecules/catalog/currency.ts'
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
      <p className="tooltip-note currency-raw-copper">
      <bdi className="price">
        <PriceCoin unit="copper" assetBaseUrl={assetBaseUrl} />
        {formatRawCopperAmount(copper)}
        <span className="sr-only">{currencySrOnlyUnit('copper')}</span>
      </bdi>
    </p>
    </>
  )
}