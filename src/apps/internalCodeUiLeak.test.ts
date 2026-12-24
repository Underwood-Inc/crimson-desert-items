import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import {
  acquisitionStatusLabel,
  formatEffectLine,
  RAW_INTERNAL_CODE_IN_UI,
  resolvedSectionTitle,
  textHasNoRawInternalCode,
} from '../molecules/catalog/internalCodeLabel.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function collectStrings(value: unknown, out: string[]): void {
  if (value == null) return
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed) out.push(trimmed)
    return
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectStrings(entry, out)
    return
  }
  if (typeof value === 'object') {
    for (const entry of Object.values(value as Record<string, unknown>)) collectStrings(entry, out)
  }
}

function assertNoLeak(text: string, context: string): void {
  if (textHasNoRawInternalCode(text)) return
  const match = text.match(RAW_INTERNAL_CODE_IN_UI)
  throw new Error(`${context}: raw internal code "${match?.[0] ?? text}" in "${text}"`)
}

describe('rendered UI text avoids raw internal codes', () => {
  test('Fortune III effects and Blessing of Nature I categories', () => {
    for (const itemId of ['fortune-iii', 'blessing-of-nature-i'] as const) {
      const item = catalog.getItemDetail(itemId)
      expect(item).toBeTruthy()
      for (const effect of item!.effects) {
        assertNoLeak(formatEffectLine(effect.name, effect.category), `${itemId} effect`)
      }
    }
  })

  test('every effect row category maps to readable copy', () => {
    const offenders: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const effect of item.effects) {
        const line = formatEffectLine(effect.name, effect.category)
        if (!textHasNoRawInternalCode(line)) offenders.push(`${row.id}: ${line}`)
      }
    }
    expect(offenders).toEqual([])
  })

  test('section headings and acquisition labels across the catalog', () => {
    const offenders: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of mergeItemSections(item.sections)) {
        const heading = resolvedSectionTitle(section)
        if (!textHasNoRawInternalCode(heading)) offenders.push(`${row.id} heading: ${heading}`)
      }
      if (item.petMountAcquisition?.status) {
        const label = acquisitionStatusLabel(item.petMountAcquisition.status)
        if (!textHasNoRawInternalCode(label)) offenders.push(`${row.id} acquisition: ${label}`)
      }
    }
    expect(offenders).toEqual([])
  })

  test(
    'presented Sold By rows never expose raw store ids or snake_case codes',
    () => {
      const offenders: string[] = []
      for (const row of catalog.queryList(DEFAULT_QUERY)) {
        const item = catalog.getItemDetail(row.id)
        if (!item) continue
        for (const section of mergeItemSections(item.sections)) {
          const title = section.title.trim()
          if (title !== 'Sold By' && title !== 'Vendors') continue
          const presented = presentSection(section, {
            scrapedQuotes: catalog.getScrapedPriceQuotes(row.id),
            knownSellCopper: knownSellCopperFromQuotes(
              catalog.getScrapedPriceQuotes(row.id),
              item.sellPrice,
              item.metrics.price?.base ?? null,
            ),
            sellerReadableShops: catalog.getSellerReadableShops(),
            vendorShopAliases: catalog.getVendorShopAliases(),
            vendorFullLines: item.vendorLines,
          })
          const strings: string[] = []
          collectStrings(presented, strings)
          for (const text of strings) {
            if (!textHasNoRawInternalCode(text)) offenders.push(`${row.id} Sold By: ${text}`)
          }
        }
      }
      expect(offenders).toEqual([])
    },
    120_000,
  )
})