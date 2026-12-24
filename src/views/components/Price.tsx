import { Fragment, type ReactNode } from 'react'
import { currencyUnitMatchesInCopy } from '../../molecules/catalog/currencyCopy.ts'
import { currencyIconPath, priceDisplayFromCopper, type StatedCurrency } from '../../molecules/catalog/currency.ts'
import { formatMetricValue } from '../../molecules/catalog/metricFormat.ts'
import { metricPriceBaseToCopper } from '../../molecules/catalog/priceCopper.ts'
import { publicAssetUrl } from '../../molecules/catalog/publicAssets.ts'
import type { MetricUnit } from '../../atoms/metricUnit.ts'
import { IconImage } from './IconImage.tsx'
import { InfoTip } from './InfoTip.tsx'

const CONVERSION_TIP = '100\u00a0copper\u00a0=\u00a01\u00a0silver.'

function currencyCoinLabel(unit: StatedCurrency): string {
  return unit === 'silver' ? 'Silver coin' : 'Copper coin'
}

function currencyCoinTip(unit: StatedCurrency): string {
  return `${currencyCoinLabel(unit)}\u00a0·\u00a0${CONVERSION_TIP}`
}

/**
 * Shared coin glyph used by Price and by label copy.
 * Kept as an img so parent span { display:block } rules cannot wrap it away from nearby text.
 */
export function PriceCoin({
  unit,
  assetBaseUrl,
}: {
  unit: StatedCurrency
  assetBaseUrl: string
}) {
  const label = currencyCoinLabel(unit)
  const tip = currencyCoinTip(unit)
  const src = publicAssetUrl(currencyIconPath(unit), assetBaseUrl)

  return (
    <InfoTip
      tip={tip}
      className="price-coin-tip"
      tipClassName="info-tip-coin"
      placement="above"
      isolatePointer
    >
      <IconImage
        className="price-coin"
        src={src}
        alt={label}
        loading="eager"
        fallback={
          <bdi className="price-coin-fallback" aria-label={label}>
            {unit}
          </bdi>
        }
      />
    </InfoTip>
  )
}

/** Renders one monetary amount from integer copper. Coin precedes value; no unit words in UI. */
export function Price({
  copper,
  assetBaseUrl,
}: {
  copper: number | null | undefined
  assetBaseUrl: string
}) {
  if (copper == null || !Number.isFinite(copper)) return <bdi className="price">Unknown</bdi>

  const display = priceDisplayFromCopper(copper)
  return (
    <bdi className="price" aria-label={display.amountText}>
      <PriceCoin unit={display.coin} assetBaseUrl={assetBaseUrl} />
      {display.amountText}
    </bdi>
  )
}

/**
 * Replace copper/silver in curated UI copy when those words name the currency unit.
 * Never pass dynamic labels, metric names, or item names — use plain text there.
 */
export function PriceCopy({
  text,
  assetBaseUrl,
}: {
  text: string
  assetBaseUrl: string
}) {
  const parts: ReactNode[] = []
  const hits = currencyUnitMatchesInCopy(text)
  if (hits.length === 0) return <>{text}</>
  let lastIndex = 0
  let key = 0
  for (const hit of hits) {
    if (hit.index > lastIndex) parts.push(text.slice(lastIndex, hit.index))
    parts.push(<PriceCoin key={`price-copy-${key++}`} unit={hit.unit} assetBaseUrl={assetBaseUrl} />)
    lastIndex = hit.index + hit.length
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))
  return (
    <bdi className="price-copy">
      {parts.map((part, index) => (
        <Fragment key={index}>{part}</Fragment>
      ))}
    </bdi>
  )
}

/** Metric cells that are silver currency go through Price; other units stay plain text. */
export function MetricPrice({
  value,
  unit,
  assetBaseUrl,
}: {
  value: number
  unit: MetricUnit
  assetBaseUrl: string
}) {
  if (unit === 'silver') {
    const copper = metricPriceBaseToCopper(value)
    if (copper != null) return <Price copper={copper} assetBaseUrl={assetBaseUrl} />
  }
  if (unit === 'boolean') return <>{formatMetricValue(value, unit)}</>
  return <bdi className="figure">{formatMetricValue(value, unit)}</bdi>
}