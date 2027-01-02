import type { ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './StatsBlock.module.scss'
import { bareStoredPriceToCopper } from '../../molecules/catalog/craftingCost.ts'
import type { RecipeIngredientRow } from '../../molecules/catalog/recipeIngredientRows.ts'
import { chipLooksLikeNumericStat, presentStatChips } from '../../molecules/item/statPresentation.ts'
import { ItemStatsDisplay } from './ItemStatsDisplay.tsx'
import { Price } from './Price.tsx'
import { RecipeIngredientList } from './RecipeIngredientList.tsx'
import { DetailEntryTable } from './DetailEntryTable.tsx'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import type { FoodTrustRow } from '../../molecules/catalog/foodTrustPresentation.ts'
import type { NpcTrustRewardRow } from '../../molecules/catalog/compactListPresentation.ts'
import { FoodTrustPointsTable } from './FoodTrustPointsTable.tsx'
import type { DispatchOperationView } from '../../molecules/catalog/dispatchOperationsPresentation.ts'
import { DetailDispatchOperationList } from './DetailDispatchOperationList.tsx'
import { SearchHighlightedText } from './SearchHighlightedText.tsx'

export interface StatsBlockChip {
  label: string
  value: string
  valueCopper?: number | null
  valueKind?: 'price' | 'text'
  favoriteTrustPoints?: number
  foodTrustHeaderFavorite?: boolean
}

export type StatsBlockEntry =
  | { kind: 'chip'; chip: StatsBlockChip }
  | { kind: 'line'; text: string }
  | {
      kind: 'vendor'
      seller: string
      shop: string
      priceCopper?: number | null
      priceLabel?: string
      requirement?: string
      prices?: Array<{ label: string; copper: number }>
    }
  | { kind: 'craftRecipe'; ingredients: RecipeIngredientRow[] }
  | { kind: 'compactRow'; segments: string[] }
  | { kind: 'npcTrustList'; intro: string; rows: NpcTrustRewardRow[] }
  | {
      kind: 'entryTable'
      columns: Array<{ id: string; label: string; align?: 'left' | 'right' }>
      rows: string[][]
    }
  | {
      kind: 'dispatchOperationList'
      intro: string
      operations: DispatchOperationView[]
      declaredOperationCount?: number | null
    }
  | {
      kind: 'foodTrustList'
      rows: FoodTrustRow[]
      headerFavorite?: { name: string; points: number } | null
    }

const PRICE_CHIP_LABELS = new Set(['Buy', 'Sell', 'Price', 'Stock'])

/** Coins only for explicit prices — never because the value looks numeric (mount/pet stats, levels, etc.). */
function chipValueIsPrice(chip: StatsBlockChip): boolean {
  if (chip.valueKind === 'text') return false
  if (chip.valueCopper != null && Number.isFinite(chip.valueCopper)) return true
  if (chip.valueKind === 'price') {
    if (
      PRICE_CHIP_LABELS.has(chip.label) ||
      /^sell\b/i.test(chip.label) ||
      /^buy\b/i.test(chip.label) ||
      chip.label === 'Price' ||
      /price$/i.test(chip.label)
    ) {
      return true
    }
    return bareStoredPriceToCopper(chip.value) != null
  }
  return false
}

function PriceAmount({
  copper,
  amountText,
  assetBaseUrl,
}: {
  copper?: number | null
  amountText?: string
  assetBaseUrl: string
}) {
  if (copper != null && Number.isFinite(copper)) {
    return <Price assetBaseUrl={assetBaseUrl} copper={copper} />
  }
  if (amountText != null) {
    const parsed = bareStoredPriceToCopper(amountText)
    if (parsed != null) return <Price assetBaseUrl={assetBaseUrl} copper={parsed} />
    return <bdi className={cls(styles, 'price')}>{amountText}</bdi>
  }
  return <bdi className={cls(styles, 'price')}>Unknown</bdi>
}

function Chip({ chip, assetBaseUrl }: { chip: StatsBlockChip; assetBaseUrl: string }) {
  const hasValue =
    Boolean(chip.value?.trim()) || (chip.valueCopper != null && Number.isFinite(chip.valueCopper))
  const showPrice = hasValue && chipValueIsPrice(chip)
  return (
    <span className={cls(styles, 'refine-stat refine-stat-chip')}>
      {hasValue ? (
        <>
          <span className={cls(styles, 'refine-stat-label')}>{chip.label}</span>
          <span className={cls(styles, 'refine-stat-value')}>
            {showPrice ? (
              <PriceAmount
                copper={chip.valueCopper ?? bareStoredPriceToCopper(chip.value)}
                assetBaseUrl={assetBaseUrl}
              />
            ) : (
              <SearchHighlightedText text={chip.value} />
            )}
            {chip.favoriteTrustPoints != null ? (
              <span className={cls(styles, 'refine-stat-favorite')}>
                {' '}
                (Favorite +{chip.favoriteTrustPoints})
              </span>
            ) : null}
          </span>
        </>
      ) : (
        <SearchHighlightedText text={chip.label} />
      )}
    </span>
  )
}

function VendorRow({
  seller,
  shop,
  priceCopper,
  priceLabel,
  requirement,
  prices,
  assetBaseUrl,
}: {
  seller: string
  shop: string
  priceCopper?: number | null
  priceLabel?: string
  requirement?: string
  prices?: Array<{ label: string; copper: number }>
  assetBaseUrl: string
}) {
  const sellerText = seller.trim()
  const shopText = shop.trim()
  let place: ReactNode = null
  if (sellerText && shopText) {
    place = (
      <>
        <strong>
          <SearchHighlightedText text={sellerText} />
        </strong>
        {' at '}
        <span>
          <SearchHighlightedText text={shopText} />
        </span>
      </>
    )
  } else if (sellerText) {
    place = (
      <strong>
        <SearchHighlightedText text={sellerText} />
      </strong>
    )
  } else if (shopText) {
    place = (
      <span>
        <SearchHighlightedText text={shopText} />
      </span>
    )
  }
  const priceRows =
    prices ??
    (priceCopper != null ? [{ label: priceLabel ?? 'Price', copper: priceCopper }] : [])
  return (
    <div className={cls(styles, 'section-vendor-row')}>
      {place ? <div className={cls(styles, 'section-vendor-place')}>{place}</div> : null}
      {requirement ? (
        <p className={cls(styles, 'section-vendor-requirement')}>
          <SearchHighlightedText text={requirement} />
        </p>
      ) : null}
      {priceRows.map((row) => (
        <div className={cls(styles, 'section-vendor-price')} key={`${row.label}-${row.copper}`}>
          <span className={cls(styles, 'section-price-kind')}>{row.label}</span>
          <PriceAmount copper={row.copper} assetBaseUrl={assetBaseUrl} />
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
  materialItemId,
  materialIcon,
}: {
  chips: StatsBlockChip[]
  lines: string[]
  entries?: StatsBlockEntry[]
  assetBaseUrl: string
  materialItemId?: (name: string) => string | null
  materialIcon?: (name: string) => string | null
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
    | { kind: 'craftRecipe'; recipe: Extract<StatsBlockEntry, { kind: 'craftRecipe' }> }
    | { kind: 'compactRows'; rows: string[][] }
    | { kind: 'npcTrustList'; intro: string; rows: NpcTrustRewardRow[] }
    | {
        kind: 'entryTable'
        columns: Array<{ id: string; label: string; align?: 'left' | 'right' }>
        rows: string[][]
      }
    | {
      kind: 'dispatchOperationList'
      intro: string
      operations: DispatchOperationView[]
      declaredOperationCount?: number | null
    }
    | {
      kind: 'foodTrustList'
      rows: FoodTrustRow[]
      headerFavorite?: { name: string; points: number } | null
    }
  > = []

  for (const entry of ordered) {
    if (entry.kind === 'chip') {
      const last = groups[groups.length - 1]
      if (last?.kind === 'chips') last.chips.push(entry.chip)
      else groups.push({ kind: 'chips', chips: [entry.chip] })
      continue
    }
    if (entry.kind === 'line') {
      const last = groups[groups.length - 1]
      if (last?.kind === 'lines') last.lines.push(entry.text)
      else groups.push({ kind: 'lines', lines: [entry.text] })
      continue
    }
    if (entry.kind === 'vendor') {
      const last = groups[groups.length - 1]
      if (last?.kind === 'vendors') last.rows.push(entry)
      else groups.push({ kind: 'vendors', rows: [entry] })
      continue
    }
    if (entry.kind === 'craftRecipe') {
      groups.push({ kind: 'craftRecipe', recipe: entry })
      continue
    }
    if (entry.kind === 'compactRow') {
      const last = groups[groups.length - 1]
      if (last?.kind === 'compactRows') last.rows.push(entry.segments)
      else groups.push({ kind: 'compactRows', rows: [entry.segments] })
      continue
    }
    if (entry.kind === 'npcTrustList') {
      groups.push({ kind: 'npcTrustList', intro: entry.intro, rows: entry.rows })
      continue
    }
    if (entry.kind === 'entryTable') {
      groups.push({ kind: 'entryTable', columns: entry.columns, rows: entry.rows })
      continue
    }
    if (entry.kind === 'dispatchOperationList') {
      groups.push({
        kind: 'dispatchOperationList',
        intro: entry.intro,
        operations: entry.operations,
        declaredOperationCount: entry.declaredOperationCount,
      })
      continue
    }
    if (entry.kind === 'foodTrustList') {
      groups.push({
        kind: 'foodTrustList',
        rows: entry.rows,
        headerFavorite: entry.headerFavorite,
      })
    }
  }

  return (
    <div className={cls(styles, 'refine-stats-block')}>
      {groups.map((group, index) => {
        if (group.kind === 'chips') {
          const statChips = group.chips.filter(chipLooksLikeNumericStat)
          const otherChips = group.chips.filter((chip) => !chipLooksLikeNumericStat(chip))
          const statGroups = presentStatChips(statChips)
          return (
            <div key={`chips-${index}`}>
              {statGroups.length > 0 ? (
                <ItemStatsDisplay groups={statGroups} assetBaseUrl={assetBaseUrl} className={cls(styles, 'stats-block-metrics')} />
              ) : null}
              {otherChips.length > 0 ? (
                <div className={cls(styles, 'refine-stat-row')}>
                  {otherChips.map((chip) => (
                    <Chip key={`${chip.label}-${chip.value}`} chip={chip} assetBaseUrl={assetBaseUrl} />
                  ))}
                </div>
              ) : null}
            </div>
          )
        }
        if (group.kind === 'lines') {
          return group.lines.map((text, lineIndex) => (
            <p
              key={`line-${index}-${lineIndex}`}
              className={isNumberedStep(text) ? cls(styles, 'section-numbered-step') : undefined}
            >
              <SearchHighlightedText text={text} />
            </p>
          ))
        }
        if (group.kind === 'vendors') {
          return (
            <div className={cls(styles, 'section-vendor-list')} key={`vendors-${index}`}>
              {group.rows.map((row, rowIndex) => (
                <VendorRow
                  key={`${row.seller}-${row.shop}-${rowIndex}`}
                  seller={row.seller}
                  shop={row.shop}
                  priceCopper={row.priceCopper}
                  priceLabel={row.priceLabel}
                  requirement={row.requirement}
                  prices={row.prices}
                  assetBaseUrl={assetBaseUrl}
                />
              ))}
            </div>
          )
        }
        if (group.kind === 'npcTrustList') {
          return (
            <DetailEntryTable
              key={`npc-trust-${index}`}
              intro={group.intro}
              columns={[
                { id: 'npc', label: CATALOG_COPY.npcTrustColumnNpc },
                { id: 'location', label: CATALOG_COPY.npcTrustColumnLocation },
                { id: 'chance', label: CATALOG_COPY.npcTrustColumnChance, align: 'right' },
              ]}
              rows={group.rows.map((row) => [
                row.npc,
                row.location,
                row.chanceLabel ?? 'Guaranteed',
              ])}
              expandAllLabel={(_hidden, total) => CATALOG_COPY.npcTrustExpandAll(total)}
              collapseLabel={CATALOG_COPY.npcTrustShowFewer}
            />
          )
        }
        if (group.kind === 'dispatchOperationList') {
          return (
            <DetailDispatchOperationList
              key={`dispatch-ops-${index}`}
              intro={group.intro}
              operations={group.operations}
            />
          )
        }
        if (group.kind === 'foodTrustList') {
          return (
            <FoodTrustPointsTable
              key={`food-trust-${index}`}
              rows={group.rows}
              headerFavorite={group.headerFavorite}
              assetBaseUrl={assetBaseUrl}
              materialItemId={materialItemId}
              materialIcon={materialIcon}
            />
          )
        }
        if (group.kind === 'entryTable') {
          const isDroppedBy = group.columns.some((column) => column.id === 'details')
          return (
            <DetailEntryTable
              key={`entry-table-${index}`}
              columns={group.columns}
              rows={group.rows}
              expandAllLabel={
                isDroppedBy ? (_hidden, total) => CATALOG_COPY.dropSourceExpandAll(total) : undefined
              }
              collapseLabel={isDroppedBy ? CATALOG_COPY.dropSourceShowFewer : undefined}
            />
          )
        }
        if (group.kind === 'craftRecipe') {
          return (
            <RecipeIngredientList key={`craft-${index}`} ingredients={group.recipe.ingredients} />
          )
        }
        return null
      })}
    </div>
  )
}