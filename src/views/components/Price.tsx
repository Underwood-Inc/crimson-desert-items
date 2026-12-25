import { Fragment, type ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './Price.module.scss'
import { currencyUnitMatchesInCopy } from '../../molecules/catalog/currencyCopy.ts'
import {
  currencyIconPath,
  currencySrOnlyUnit,
  priceDisplayFromCopper,
  type StatedCurrency,
} from '../../molecules/catalog/currency.ts'
import { formatMetricValue } from '../../molecules/catalog/metricFormat.ts'
import { metricPriceBaseToCopper } from '../../molecules/catalog/priceCopper.ts'
import { publicAssetUrl } from '../../molecules/catalog/publicAssets.ts'
import type { MetricUnit } from '../../atoms/metricUnit.ts'
import { IconImage } from './IconImage.tsx'
import { currencyTooltipId } from '../../atoms/tooltipTarget.ts'
import { RichTooltipTrigger } from './RichTooltipTrigger.tsx'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'

function currencyCoinAccessibleName(decorative: boolean, unit: StatedCurrency): string | undefined {
  if (decorative) return CATALOG_COPY.currencyDetails
  return unit === 'silver' ? CATALOG_COPY.silverCoin : CATALOG_COPY.copperCoin
}

/**
 * Shared coin glyph used by Price and by label copy.
 * Kept as an img so parent span { display:block } rules cannot wrap it away from nearby text.
 */
export function PriceCoin({
  unit,
  assetBaseUrl,
  priceCopper,
  decorative = false,
}: {
  unit: StatedCurrency
  assetBaseUrl: string
  /** Stored copper for silver rich tooltips (silver triggers only). */
  priceCopper?: number | null
  /** When true, coin is decorative beside an amount or copy word (no duplicate unit announcement). */
  decorative?: boolean
}) {
  const tooltipCopper = unit === 'silver' ? priceCopper : null
  const src = publicAssetUrl(currencyIconPath(unit), assetBaseUrl)
  const accessibleName = currencyCoinAccessibleName(decorative, unit)

  return (
    <RichTooltipTrigger
      tooltipId={currencyTooltipId(unit, tooltipCopper)}
      className={cls(styles, 'price-coin-tip')}
      isolatePointer
      accessibleName={accessibleName}
    >
      <IconImage
        className={cls(styles, 'price-coin')}
        src={src}
        alt=""
        loading="eager"
        fallback={
          <bdi className={cls(styles, 'price-coin-fallback')} aria-hidden="true">
            {unit}
          </bdi>
        }
      />
    </RichTooltipTrigger>
  )
}

/** Signed copper delta with coin glyph before amount; no visible unit words. */
export function PriceDelta({
  copper,
  assetBaseUrl,
  className,
}: {
  copper: number
  assetBaseUrl: string
  className?: string
}) {
  if (!Number.isFinite(copper) || copper === 0) return null
  return (
    <bdi className={className}>
      {copper > 0 ? '+' : null}
      <Price copper={copper} assetBaseUrl={assetBaseUrl} />
    </bdi>
  )
}

/** Renders one monetary amount from integer copper. Coin precedes value; no visible unit words. */
export function Price({
  copper,
  assetBaseUrl,
}: {
  copper: number | null | undefined
  assetBaseUrl: string
}) {
  if (copper == null || !Number.isFinite(copper)) return <bdi className={cls(styles, 'price')}>Unknown</bdi>

  const display = priceDisplayFromCopper(copper)
  return (
    <bdi className={cls(styles, 'price')}>
      <PriceCoin unit={display.coin} assetBaseUrl={assetBaseUrl} priceCopper={copper} decorative />
      {display.amountText}
      <span className="sr-only">{currencySrOnlyUnit(display.coin)}</span>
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
    parts.push(
      <PriceCoin key={`price-copy-${key++}`} unit={hit.unit} assetBaseUrl={assetBaseUrl} decorative />,
    )
    lastIndex = hit.index + hit.length
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))
  return (
    <bdi className={cls(styles, 'price-copy')}>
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
  return <bdi className={cls(styles, 'figure')}>{formatMetricValue(value, unit)}</bdi>
}