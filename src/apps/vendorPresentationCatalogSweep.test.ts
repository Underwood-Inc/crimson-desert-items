import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { collectSoldByRows } from '../molecules/catalog/soldByPresentation.ts'
import {
  expandShopLabel,
  isBrokenStreetVendorParseRow,
  isGluedPriceVendorRow,
  isMashedSoldBySpacedLine,
  isFragmentaryVendorShopRow,
  isQuestRequirementProse,
  looksLikeSellerToken,
  normalizeVendorShop,
  pairVendorTokens,
  parseDuplicateSellerSoldByLine,
  parseGluedSellerShopRequirementLine,
  parseMashedRecoverableLink,
  parseMashedSoldByToken,
  parseSellerShopAfterRequirementLine,
  parseSpacedSoldByLine,
  peelRequirementFromShopLabel,
} from '../molecules/catalog/vendorPresentation.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function priceContext(itemId: string) {
  const item = catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  const scrapedQuotes = catalog.getScrapedPriceQuotes(itemId)
  return {
    scrapedQuotes,
    knownSellCopper: knownSellCopperFromQuotes(
      scrapedQuotes,
      item.sellPrice,
      item.metrics.price?.base ?? null,
    ),
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
  }
}

function exerciseVendorLine(line: string) {
  const text = line.trim()
  if (!text) return
  for (const row of parseSpacedSoldByLine(text)) {
    isGluedPriceVendorRow(row)
    isBrokenStreetVendorParseRow(row)
  }
  for (const row of parseGluedSellerShopRequirementLine(text)) {
    isGluedPriceVendorRow(row)
  }
  for (const row of parseDuplicateSellerSoldByLine(text)) {
    isBrokenStreetVendorParseRow(row)
  }
  parseSellerShopAfterRequirementLine(text)
  isMashedSoldBySpacedLine(text)
  isQuestRequirementProse(text)
}

function exerciseVendorToken(token: string, shopHint?: string) {
  const text = token.trim()
  if (!text) return
  parseMashedSoldByToken(text)
  parseMashedRecoverableLink(text)
  expandShopLabel(text, shopHint)
  peelRequirementFromShopLabel(text)
  normalizeVendorShop(text)
  looksLikeSellerToken(text)
}

describe('vendor presentation catalog sweep', () => {
  test('parses sqlite vendor lines, tokens, and sold-by sections', () => {
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    let lineCount = 0
    let tokenCount = 0
    let soldBySections = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const ctx = priceContext(row.id)

      for (const line of item.vendorLines) {
        exerciseVendorLine(line)
        lineCount += 1
      }
      if (item.vendorLines.length > 0) {
        collectSoldByRows(
          [],
          ctx.scrapedQuotes,
          ctx.knownSellCopper,
          [],
          ctx.sellerReadableShops,
          ctx.vendorShopAliases,
          item.vendorLines,
        )
        for (let start = 0; start < item.vendorLines.length; start += 1) {
          pairVendorTokens(item.vendorLines.slice(start))
        }
      }
      const pairedFull = pairVendorTokens(item.vendorLines)
      for (const vendor of pairedFull.vendors) {
        expandShopLabel(vendor.shop, shops.get(normalizeVendorShop(vendor.shop)))
        peelRequirementFromShopLabel(vendor.shop)
        isFragmentaryVendorShopRow(vendor, pairedFull.vendors)
        isGluedPriceVendorRow(vendor)
        isBrokenStreetVendorParseRow(vendor)
      }

      for (const section of mergeItemSections(item.sections)) {
        const title = section.title.trim()
        if (title !== 'Sold By' && title !== 'Vendors' && title !== 'Recoverable Items') continue

        const tokens = section.lineTokens.map((entry) => String(entry ?? ''))
        const { vendors } = pairVendorTokens(tokens)
        pairVendorTokens(section.lines)
        for (const vendor of vendors) {
          expandShopLabel(vendor.shop, aliases.get(normalizeVendorShop(vendor.shop)))
        }
        for (let start = 0; start < tokens.length; start += 1) {
          for (let end = start + 1; end <= Math.min(tokens.length, start + 10); end += 1) {
            pairVendorTokens(tokens.slice(start, end))
          }
        }
        for (const token of tokens) {
          exerciseVendorToken(token, shops.get(normalizeVendorShop(token)) ?? undefined)
          tokenCount += 1
        }
        for (const line of section.lines) {
          exerciseVendorLine(line)
          lineCount += 1
        }

        collectSoldByRows(
          tokens,
          ctx.scrapedQuotes,
          ctx.knownSellCopper,
          section.lines,
          ctx.sellerReadableShops,
          ctx.vendorShopAliases,
          ctx.vendorFullLines,
        )
        const presented = presentSection(section, {
          ...ctx,
          recoverable:
            title === 'Recoverable Items'
              ? {
                  silverPriceBase: item.metrics.price?.base ?? null,
                  vendorQuotes: ctx.scrapedQuotes,
                  knownSellCopper: ctx.knownSellCopper,
                }
              : undefined,
        })
        expect(presented.entries.length + presented.chips.length).toBeGreaterThan(0)
        soldBySections += 1
      }
    }

    expect(soldBySections).toBeGreaterThan(500)
    expect(lineCount).toBeGreaterThan(2_000)
    expect(tokenCount).toBeGreaterThan(5_000)
  }, 180_000)
})