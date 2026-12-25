import { Fragment, type ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './Price.module.scss'
import { currencyUnitMatchesInCopy } from '../../molecules/catalog/currencyCopy.ts'
import {
  currencySrOnlyUnit,
  formatRawCopperAmount,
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

/** Only file in src/ that names bundled coin SVG assets (enforced by currencyCoinSingleSource.test.ts). */
const COPPER_CURRENCY_ICON = 'icons/coin_bronze.svg'
const SILVER_CURRENCY_ICON = 'icons/coin_silver.svg'

export function currencyIconPath(unit: StatedCurrency): string {
  return unit === 'copper' ? COPPER_CURRENCY_ICON : SILVER_CURRENCY_ICON
}

function currencyCoinAccessibleName(decorative: boolean, unit: StatedCurrency): string | undefined {
  if (decorative) return CATALOG_COPY.currencyDetails
  return unit === 'silver' ? CATALOG_COPY.silverCoin : CATALOG_COPY.copperCoin
}

function PriceCoin({
  unit,
  assetBaseUrl,
  priceCopper,
  decorative = false,
}: {
  unit: StatedCurrency
  assetBaseUrl: string
  /** Stored copper for silver rich tooltips (silver triggers only). */
  priceCopper?: number | null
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
      <span className={cls(styles, 'price-coin')}>
        <IconImage
          src={src}
          alt=""
          loading="eager"
          fallback={
            <bdi className={cls(styles, 'price-coin-fallback')} aria-hidden="true">
              {unit}
            </bdi>
          }
        />
      </span>
    </RichTooltipTrigger>
  )
}

export type PriceSignMode = 'none' | 'auto' | 'always'

export type PriceProps = {
  assetBaseUrl: string
  className?: string
  /** Prefix + before positive deltas; auto matches legacy PriceDelta (+ only when copper > 0). */
  sign?: PriceSignMode
} & (
  | { copper: number | null | undefined; rawCopper?: boolean }
  | { glyph: StatedCurrency }
  | { literal: { unit: StatedCurrency; amount: string } }
)

function priceSignPrefix(copper: number, sign: PriceSignMode): string | null {
  if (sign === 'none' || copper === 0) return null
  if (copper > 0) return '+'
  if (sign === 'always' && copper < 0) return '-'
  return null
}

/** Single presentational currency renderer: coin glyph(s) + amounts from stored copper. */
export function Price(props: PriceProps) {
  const { assetBaseUrl, className, sign = 'none' } = props

  if ('glyph' in props) {
    return <PriceCoin unit={props.glyph} assetBaseUrl={assetBaseUrl} decorative />
  }

  if ('literal' in props) {
    const { unit, amount } = props.literal
    return (
      <bdi className={[cls(styles, 'price'), className].filter(Boolean).join(' ')}>
        <PriceCoin unit={unit} assetBaseUrl={assetBaseUrl} decorative />
        {amount}
        <span className="sr-only">{currencySrOnlyUnit(unit)}</span>
      </bdi>
    )
  }

  const { copper, rawCopper } = props
  if (copper == null || !Number.isFinite(copper)) {
    return <bdi className={[cls(styles, 'price'), className].filter(Boolean).join(' ')}>Unknown</bdi>
  }

  if (rawCopper) {
    return (
      <bdi className={[cls(styles, 'price'), className].filter(Boolean).join(' ')}>
        <PriceCoin unit="copper" assetBaseUrl={assetBaseUrl} />
        {formatRawCopperAmount(copper)}
        <span className="sr-only">{currencySrOnlyUnit('copper')}</span>
      </bdi>
    )
  }

  const display = priceDisplayFromCopper(copper)
  const prefix = priceSignPrefix(copper, sign)

  return (
    <bdi className={[cls(styles, 'price'), className].filter(Boolean).join(' ')}>
      {prefix ? (
        <span className={cls(styles, 'price-sign')} aria-hidden="true">
          {prefix}
        </span>
      ) : null}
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
    parts.push(<Price key={`price-copy-${key++}`} glyph={hit.unit} assetBaseUrl={assetBaseUrl} />)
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