import { bareVendorPriceProps } from '../../molecules/catalog/craftingCost.ts'
import { Price } from './Price.tsx'

export interface StatsBlockChip {
  label: string
  value: string
  valueKind?: 'price' | 'text'
}

export type StatsBlockEntry =
  | { kind: 'chip'; chip: StatsBlockChip }
  | { kind: 'line'; text: string }
  | {
      kind: 'vendor'
      seller: string
      shop: string
      priceText?: string
      priceLabel?: string
    }

const PRICE_CHIP_LABELS = new Set(['Buy', 'Sell', 'Price', 'Stock'])

function chipValueIsPrice(chip: StatsBlockChip): boolean {
  if (chip.valueKind === 'price') return true
  if (chip.valueKind === 'text') return false
  return PRICE_CHIP_LABELS.has(chip.label)
}

function PriceAmount({ amountText, assetBaseUrl }: { amountText: string; assetBaseUrl: string }) {
  const props = bareVendorPriceProps(amountText)
  if (props) return <Price assetBaseUrl={assetBaseUrl} {...props} />
  return <>{amountText}</>
}

function Chip({ chip, assetBaseUrl }: { chip: StatsBlockChip; assetBaseUrl: string }) {
  const showPrice = chip.value && chipValueIsPrice(chip)
  return (
    <span className="refine-stat refine-stat-chip">
      {chip.value ? (
        <>
          <span className="refine-stat-label">{chip.label}</span>
          <span className="refine-stat-value">
            {showPrice ? (
              <PriceAmount amountText={chip.value} assetBaseUrl={assetBaseUrl} />
            ) : (
              chip.value
            )}
          </span>
        </>
      ) : (
        chip.label
      )}
    </span>
  )
}

function VendorRow({
  seller,
  shop,
  priceText,
  priceLabel,
  assetBaseUrl,
}: {
  seller: string
  shop: string
  priceText?: string
  priceLabel?: string
  assetBaseUrl: string
}) {
  const place =
    shop.trim().length > 0 ? (
      <>
        <strong>{seller}</strong>
        {' at '}
        <span>{shop}</span>
      </>
    ) : (
      <strong>{seller}</strong>
    )
  return (
    <div className="section-vendor-row">
      <div className="section-vendor-place">{place}</div>
      {priceText ? (
        <div className="section-vendor-price">
          <span className="section-price-kind">{priceLabel ?? 'Price'}</span>
          <PriceAmount amountText={priceText} assetBaseUrl={assetBaseUrl} />
        </div>
      ) : null}
    </div>
  )
}

function isNumberedStep(text: string): boolean {
  return /^\d+\.\s+\S/.test(text.trim())
}

export function StatsBlock({
  chips,
  lines,
  entries,
  assetBaseUrl,
}: {
  chips: StatsBlockChip[]
  lines: string[]
  entries?: StatsBlockEntry[]
  assetBaseUrl: string
}) {
  const ordered: StatsBlockEntry[] =
    entries ??
    ([
      ...chips.map((chip) => ({ kind: 'chip' as const, chip })),
      ...lines.map((text) => ({ kind: 'line' as const, text })),
    ] as StatsBlockEntry[])

  const groups: Array<
    | { kind: 'chips'; chips: StatsBlockChip[] }
    | { kind: 'lines'; lines: string[] }
    | { kind: 'vendors'; rows: Extract<StatsBlockEntry, { kind: 'vendor' }>[] }
  > = []

  for (const entry of ordered) {
    const last = groups[groups.length - 1]
    if (entry.kind === 'chip') {
      if (last?.kind === 'chips') last.chips.push(entry.chip)
      else groups.push({ kind: 'chips', chips: [entry.chip] })
      continue
    }
    if (entry.kind === 'vendor') {
      if (last?.kind === 'vendors') last.rows.push(entry)
      else groups.push({ kind: 'vendors', rows: [entry] })
      continue
    }
    if (last?.kind === 'lines') last.lines.push(entry.text)
    else groups.push({ kind: 'lines', lines: [entry.text] })
  }

  return (
    <div className="stats-block">
      {groups.map((group, groupIndex) => {
        if (group.kind === 'vendors') {
          return (
            <div className="section-vendor-list" key={`vendors-${groupIndex}`}>
              {group.rows.map((row, index) => (
                <VendorRow
                  key={`${row.seller}-${row.shop}-${row.priceText ?? ''}-${index}`}
                  seller={row.seller}
                  shop={row.shop}
                  priceText={row.priceText}
                  priceLabel={row.priceLabel}
                  assetBaseUrl={assetBaseUrl}
                />
              ))}
            </div>
          )
        }
        if (group.kind === 'chips') {
          return (
            <div className="refine-stats" key={`chips-${groupIndex}`}>
              {group.chips.map((chip, index) => (
                <Chip chip={chip} assetBaseUrl={assetBaseUrl} key={`${chip.label}-${chip.value}-${index}`} />
              ))}
            </div>
          )
        }
        return (
          <div className="tooltip-notes" key={`lines-${groupIndex}`}>
            {group.lines.map((line, index) => (
              <p className={isNumberedStep(line) ? 'tooltip-step' : 'tooltip-note'} key={`${line}-${index}`}>
                {line}
              </p>
            ))}
          </div>
        )
      })}
    </div>
  )
}