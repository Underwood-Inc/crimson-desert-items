import { bareVendorPriceProps } from '../../molecules/catalog/craftingCost.ts'
import { Price } from './Price.tsx'

export interface StatsBlockChip {
  label: string
  value: string
}

export type StatsBlockEntry =
  | { kind: 'chip'; chip: StatsBlockChip }
  | { kind: 'line'; text: string }

function ChipValue({ chip, assetBaseUrl }: { chip: StatsBlockChip; assetBaseUrl: string }) {
  const priceProps = bareVendorPriceProps(chip.value)
  if (priceProps) {
    return <Price assetBaseUrl={assetBaseUrl} {...priceProps} />
  }
  return <>{chip.value}</>
}

function Chip({ chip, assetBaseUrl }: { chip: StatsBlockChip; assetBaseUrl: string }) {
  return (
    <span className="refine-stat">
      {chip.value ? (
        <>
          {chip.label}{' '}
          <b>
            <ChipValue chip={chip} assetBaseUrl={assetBaseUrl} />
          </b>
        </>
      ) : (
        chip.label
      )}
    </span>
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
  const ordered = entries ?? [
    ...chips.map((chip) => ({ kind: 'chip' as const, chip })),
    ...lines.map((text) => ({ kind: 'line' as const, text })),
  ]
  const groups: Array<
    | { kind: 'chips'; chips: StatsBlockChip[] }
    | { kind: 'lines'; lines: string[] }
  > = []
  for (const entry of ordered) {
    const last = groups[groups.length - 1]
    if (entry.kind === 'chip') {
      if (last?.kind === 'chips') last.chips.push(entry.chip)
      else groups.push({ kind: 'chips', chips: [entry.chip] })
    } else if (last?.kind === 'lines') {
      last.lines.push(entry.text)
    } else {
      groups.push({ kind: 'lines', lines: [entry.text] })
    }
  }

  return (
    <div className="stats-block">
      {groups.map((group, groupIndex) =>
        group.kind === 'chips' ? (
          <div className="refine-stats" key={`chips-${groupIndex}`}>
            {group.chips.map((chip, index) => (
              <Chip chip={chip} assetBaseUrl={assetBaseUrl} key={`${chip.label}-${chip.value}-${index}`} />
            ))}
          </div>
        ) : (
          <div className="tooltip-notes" key={`lines-${groupIndex}`}>
            {group.lines.map((line, index) => (
              <p className={isNumberedStep(line) ? 'tooltip-step' : 'tooltip-note'} key={`${line}-${index}`}>
                {line}
              </p>
            ))}
          </div>
        ),
      )}
    </div>
  )
}
