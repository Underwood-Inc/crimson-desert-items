import type { ReactNode } from 'react'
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
      requirement?: string
      prices?: Array<{ label: string; priceText: string; currency?: 'copper' | 'silver' }>
    }
  | { kind: 'craftTable'; headers: string[]; rows: string[][] }

const PRICE_CHIP_LABELS = new Set(['Buy', 'Sell', 'Price', 'Stock'])

function chipValueIsPrice(chip: StatsBlockChip): boolean {
  if (chip.valueKind === 'price') return true
  if (chip.valueKind === 'text') return false
  return PRICE_CHIP_LABELS.has(chip.label) || /^sell\b/i.test(chip.label)
}

function PriceAmount({
  amountText,
  currency,
  priceLabel,
  assetBaseUrl,
}: {
  amountText: string
  priceLabel?: string
  currency?: 'copper' | 'silver'
  assetBaseUrl: string
}) {
  if (
    currency == null &&
    priceLabel &&
    /^(buyback price|sell price)$/i.test(priceLabel.trim()) &&
    /^\d+(?:\.\d+)?$/.test(amountText.trim())
  ) {
    currency = 'silver'
  }
  if (currency === 'silver' && /^\d+(?:\.\d+)?$/.test(amountText.trim())) {
    const value = Number(amountText)
    if (Number.isFinite(value)) return <Price assetBaseUrl={assetBaseUrl} silver={value} />
  }
  if (currency === 'copper' && /^\d+$/.test(amountText.trim())) {
    const value = Number(amountText)
    if (Number.isFinite(value)) return <Price assetBaseUrl={assetBaseUrl} copper={value} />
  }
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
              <PriceAmount amountText={chip.value} priceLabel={chip.label} assetBaseUrl={assetBaseUrl} />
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
  requirement,
  prices,
  assetBaseUrl,
}: {
  seller: string
  shop: string
  priceText?: string
  priceLabel?: string
  requirement?: string
  prices?: Array<{ label: string; priceText: string; currency?: 'copper' | 'silver' }>
  assetBaseUrl: string
}) {
  const sellerText = seller.trim()
  const shopText = shop.trim()
  let place: ReactNode = null
  if (sellerText && shopText) {
    place = (
      <>
        <strong>{sellerText}</strong>
        {' at '}
        <span>{shopText}</span>
      </>
    )
  } else if (sellerText) {
    place = <strong>{sellerText}</strong>
  } else if (shopText) {
    place = <span>{shopText}</span>
  }
  return (
    <div className="section-vendor-row">
      {place ? <div className="section-vendor-place">{place}</div> : null}
      {requirement ? <p className="section-vendor-requirement">{requirement}</p> : null}
      {(prices ?? (priceText ? [{ label: priceLabel ?? 'Price', priceText }] : [])).map((row) => (
        <div className="section-vendor-price" key={`${row.label}-${row.priceText}`}>
          <span className="section-price-kind">{row.label}</span>
          <PriceAmount
            amountText={row.priceText}
            priceLabel={row.label}
            currency={row.currency}
            assetBaseUrl={assetBaseUrl}
          />
        </div>
      ))}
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
    | { kind: 'craftTable'; headers: string[]; rows: string[][] }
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
    if (entry.kind === 'craftTable') {
      groups.push({
        kind: 'craftTable',
        headers: entry.headers,
        rows: entry.rows,
      })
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
                  requirement={row.requirement}
                  prices={row.prices}
                  assetBaseUrl={assetBaseUrl}
                />
              ))}
            </div>
          )
        }
        if (group.kind === 'craftTable') {
          return (
            <table className="craft-ingredient-table" key={`craft-table-${groupIndex}`}>
              <thead>
                <tr>
                  {group.headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row, rowIndex) => (
                  <tr key={`craft-row-${rowIndex}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`craft-cell-${rowIndex}-${cellIndex}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
        if (group.kind === 'chips') {
          const labelOnly = group.chips.every((chip) => !chip.value?.trim())
          if (labelOnly) {
            return (
              <div className="tooltip-notes" key={`chips-${groupIndex}`}>
                {group.chips.map((chip, index) => (
                  <p className="tooltip-note" key={`${chip.label}-${index}`}>
                    {chip.label}
                  </p>
                ))}
              </div>
            )
          }
          return (
            <div className="refine-stats is-plain" key={`chips-${groupIndex}`}>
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