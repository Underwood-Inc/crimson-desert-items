import { Fragment, useState, type ReactNode } from 'react'
import { currencyIconPath, displayedCurrency, type StatedCurrency } from '../../molecules/catalog/currency.ts'
import { formatMetricValue } from '../../molecules/catalog/metricFormat.ts'
import { publicAssetUrl } from '../../molecules/catalog/publicAssets.ts'
import type { MetricUnit } from '../../atoms/metricUnit.ts'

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
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <bdi className="price-coin-fallback" title={unit}>
        {unit}
      </bdi>
    )
  }
  return (
    <img
      className="price-coin"
      src={publicAssetUrl(currencyIconPath(unit), assetBaseUrl)}
      alt={unit}
      title={unit}
      onError={() => setFailed(true)}
    />
  )
}

/**
 * One reusable price control: amount + coin on a single line.
 * Root is not a span, and the amount is a text node (not a nested span), so a parent
 * rule like `.craft-score span { display: block }` cannot put the coin on the next line.
 */
export function Price({
  copper,
  silver,
  assetBaseUrl,
}: {
  copper?: number | null
  silver?: number | null
  assetBaseUrl: string
}) {
  const copperValue = copper ?? (silver == null ? null : toCopperFromSilver(silver))
  if (copperValue == null) return <bdi className="price">Unknown</bdi>

  const display = displayedCurrency(copperValue)
  return (
    <bdi className="price" title={display.text} aria-label={display.text}>
      <PriceCoin unit={display.unit} assetBaseUrl={assetBaseUrl} />
      {display.amountText}
    </bdi>
  )
}

function toCopperFromSilver(silver: number): number {
  return silver * 100
}

/** Replace copper/silver currency words in UI copy with PriceCoin. Do not use on item names from the database. */
export function PriceCopy({
  text,
  assetBaseUrl,
}: {
  text: string
  assetBaseUrl: string
}) {
  const parts: ReactNode[] = []
  const pattern = /\b(copper|silver)\b/gi
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text)) != null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index))
    const unit = match[1]!.toLowerCase() as StatedCurrency
    parts.push(<PriceCoin key={`price-copy-${key++}`} unit={unit} assetBaseUrl={assetBaseUrl} />)
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))
  if (parts.length === 0) return <>{text}</>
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
  if (unit === 'silver') return <Price silver={value} assetBaseUrl={assetBaseUrl} />
  if (unit === 'boolean') return <>{formatMetricValue(value, unit)}</>
  return <bdi className="figure">{formatMetricValue(value, unit)}</bdi>
}
