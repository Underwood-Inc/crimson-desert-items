import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection, type SectionPresentation } from '../molecules/catalog/sectionView.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import {
  acquisitionStatusLabel,
  formatEffectLine,
  textHasNoRawInternalCode,
} from '../molecules/catalog/internalCodeLabel.ts'
import {
  presentationCopyHasQualityIssue,
  PRESENTATION_QUALITY_ISSUES,
} from '../molecules/catalog/presentationCopy.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))

function collectPresentationStrings(presented: SectionPresentation, out: string[]): void {
  const push = (text: string | undefined | null) => {
    const trimmed = text?.trim()
    if (trimmed) out.push(trimmed)
  }
  for (const chip of presented.chips) {
    push(chip.label)
    push(chip.value)
    push(chip.stored)
  }
  for (const line of presented.storedLines) push(line)
  for (const line of presented.unsplittable) push(line)
  for (const entry of presented.entries) {
    if (entry.kind === 'chip') {
      push(entry.chip.label)
      push(entry.chip.value)
      push(entry.chip.stored)
    } else if (entry.kind === 'line') {
      push(entry.text)
    } else if (entry.kind === 'vendor') {
      push(entry.seller)
      push(entry.shop)
      push(entry.requirement)
      push(entry.priceLabel)
      for (const price of entry.prices ?? []) {
        push(price.label)
      }
    } else if (entry.kind === 'craftRecipe') {
      for (const row of entry.ingredients) {
        push(row.name)
        push(row.quantity)
        for (const alt of row.alternatives ?? []) push(alt)
      }
    }
  }
}

function assertPolished(text: string, context: string): void {
  if (!textHasNoRawInternalCode(text)) {
    throw new Error(`${context}: snake_case/catalog leak in "${text}"`)
  }
  if (presentationCopyHasQualityIssue(text)) {
    throw new Error(`${context}: presentation quality issue in "${text}"`)
  }
}

function sectionContext(itemId: string, item: NonNullable<ReturnType<SqliteItemCatalog['getItemDetail']>>) {
  return {
    scrapedQuotes: catalog.getScrapedPriceQuotes(itemId),
    knownSellCopper: knownSellCopperFromQuotes(
      catalog.getScrapedPriceQuotes(itemId),
      item.sellPrice,
      item.metrics.price?.base ?? null,
    ),
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
    recoverable:
      undefined as
        | undefined
        | {
            knownSellCopper: number | null
          },
  }
}

describe('rendered UI text avoids raw internal codes', () => {
  test('Fortune III effects and Blessing of Nature I categories', () => {
    for (const itemId of ['fortune-iii', 'blessing-of-nature-i'] as const) {
      const item = catalog.getItemDetail(itemId)
      expect(item).toBeTruthy()
      for (const effect of item!.effects) {
        assertPolished(formatEffectLine(effect.name, effect.category), `${itemId} effect`)
      }
    }
  })

  test(
    'every effect row category maps to readable copy',
    () => {
    const offenders: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const effect of item.effects) {
        const line = formatEffectLine(effect.name, effect.category)
        if (!textHasNoRawInternalCode(line) || presentationCopyHasQualityIssue(line)) {
          offenders.push(`${row.id}: ${line}`)
        }
      }
    }
    expect(offenders).toEqual([])
    },
    120_000,
  )

  test(
    'every presented section across the catalog uses polished copy only',
    () => {
      const offenders: string[] = []
      for (const row of catalog.queryList(DEFAULT_QUERY)) {
        const item = catalog.getItemDetail(row.id)
        if (!item) continue
        const baseContext = sectionContext(row.id, item)
        for (const section of mergeItemSections(item.sections)) {
          const title = section.title.trim()
          const presented = presentSection(section, {
            ...baseContext,
            ...(title === 'Recoverable Items'
              ? {
                  recoverable: {
                    knownSellCopper: baseContext.knownSellCopper,
                    vendorQuotes: baseContext.scrapedQuotes,
                    silverPriceBase: item.metrics.price?.base ?? null,
                  },
                }
              : {}),
          })
          const strings: string[] = []
          collectPresentationStrings(presented, strings)
          for (const text of strings) {
            try {
              assertPolished(text, `${row.id} ${title}`)
            } catch (error) {
              offenders.push(error instanceof Error ? error.message : String(error))
            }
          }
        }
        if (item.petMountAcquisition?.status) {
          const label = acquisitionStatusLabel(item.petMountAcquisition.status)
          assertPolished(label, `${row.id} acquisition`)
        }
      }
      expect(offenders).toEqual([])
    },
    300_000,
  )

  test('refinement readout has no raw statText or snake_case stat labels', () => {
    const offenders: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const refinement = buildRefinementView(item, metricsByKey, () => null)
      for (const level of refinement.levels) {
        for (const text of level.statText) {
          try {
            assertPolished(text, `${row.id} refinement statText`)
          } catch (error) {
            offenders.push(error instanceof Error ? error.message : String(error))
          }
        }
        for (const stat of level.stats) {
          for (const part of [stat.label, stat.value, ...stat.stored]) {
            if (!part?.trim()) continue
            if (PRESENTATION_QUALITY_ISSUES.levelShip.test(part)) {
              offenders.push(`${row.id} refinement stat: ${part}`)
            }
          }
        }
      }
    }
    expect(offenders).toEqual([])
  }, 300_000)
})