import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { collectSoldByRows } from '../molecules/catalog/soldByCollectRows.ts'
import { collectSoldByRowsPhaseBuild } from '../molecules/catalog/soldByCollectPhasesBuild.ts'
import { collectSoldByRowsPhaseRefine } from '../molecules/catalog/soldByCollectPhasesRefine.ts'
import { collectSoldByRowsPhaseTwo } from '../molecules/catalog/soldByCollectPhasesFinalize.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('soldByCollect phases (sqlite)', () => {
  test('collectSoldByRows finishes for every Sold By and Vendors section', () => {
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    let sections = 0
    let rows = 0

    for (const listRow of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(listRow.id)
      if (!item) continue
      const scrapedQuotes = catalog.getScrapedPriceQuotes(listRow.id)
      const knownSellCopper = knownSellCopperFromQuotes(
        scrapedQuotes,
        item.sellPrice,
        item.metrics.price?.base ?? null,
      )

      for (const section of mergeItemSections(item.sections)) {
        const title = section.title.trim()
        if (title !== 'Sold By' && title !== 'Vendors') continue
        const tokens = section.lineTokens.map((entry) => String(entry ?? ''))
        const collected = collectSoldByRows(
          tokens,
          scrapedQuotes,
          knownSellCopper,
          section.lines,
          shops,
          aliases,
          item.vendorLines,
        )
        expect(Array.isArray(collected.vendors)).toBe(true)
        rows += collected.vendors.length
        sections += 1

        const mid = collectSoldByRowsPhaseBuild(
          tokens,
          scrapedQuotes,
          knownSellCopper,
          section.lines,
          shops,
          aliases,
          item.vendorLines,
        )
        const refined = collectSoldByRowsPhaseRefine(mid)
        const finalized = collectSoldByRowsPhaseTwo(refined)
        expect(finalized.vendors.length).toBe(collected.vendors.length)
      }
    }

    expect(sections).toBeGreaterThan(500)
    expect(rows).toBeGreaterThan(800)
  }, 180_000)

  test('finalize phase preserves vendor rows when optional vendor lines repeat', () => {
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    const row = catalog.getItemDetail('iron-ore')
    expect(row).not.toBeNull()
    const scrapedQuotes = catalog.getScrapedPriceQuotes('iron-ore')
    const knownSellCopper = knownSellCopperFromQuotes(
      scrapedQuotes,
      row!.sellPrice,
      row!.metrics.price?.base ?? null,
    )
    const soldBy = row!.sections.find((section) => section.title === 'Sold By')
    expect(soldBy).toBeTruthy()
    const tokens = soldBy!.lineTokens.map((entry) => String(entry ?? ''))
    const duplicatedLines = [...soldBy!.lines, ...soldBy!.lines]
    const collected = collectSoldByRows(
      tokens,
      scrapedQuotes,
      knownSellCopper,
      duplicatedLines,
      shops,
      aliases,
      row!.vendorLines,
    )
    expect(collected.vendors.length).toBeGreaterThan(0)
  })
})