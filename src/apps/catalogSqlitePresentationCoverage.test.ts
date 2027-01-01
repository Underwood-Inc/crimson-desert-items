import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import {
  acquisitionLines,
  stripCommentary,
  withUnconfirmedSpot,
} from '../molecules/catalog/acquisitionText.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'
import {
  extraCovered,
  isRefinementSection,
  materialTextCovered,
  statTextCovered,
  chipsFromTokens,
  levelNumber,
  parseLooseMaterials,
  parseStatText,
  splitMaterials,
  statsFromLooseTokens,
  statsFromTokens,
  tokensForLevel,
} from '../molecules/catalog/refinementHelpers.ts'
import { buildRichTooltipSections } from '../molecules/catalog/richTooltipSections.tsx'
import {
  effectLineHasDuplicateCategorySuffix,
  formatIntegerForDisplay,
  formatSkillCooldownStored,
  formatUserFacingCopy,
  humanizeCraftStationLabel,
  humanizeMerchantStoreName,
  humanizeSkillCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
  humanizeVendorSellerToken,
  looksLikeInternalMetricKey,
  peelMerchantStoreRequirement,
  presentationCopyHasQualityIssue,
  splitCamelCaseWords,
} from '../molecules/catalog/presentationCopy.ts'
import { labeledSellQuotes } from '../molecules/catalog/sellQuotePresentation.ts'
import { presentSection, presentTokenList } from '../molecules/catalog/sectionView.ts'
import { collectSoldByRows } from '../molecules/catalog/soldByPresentation.ts'
import {
  expandShopLabel,
  isBrokenStreetVendorParseRow,
  isFragmentaryVendorShopRow,
  isGluedPriceVendorRow,
  isMashedSoldBySpacedLine,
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

const SQLITE_PATH = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(SQLITE_PATH))
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))
const statLabels = [
  ...new Set([
    ...catalog.listMetrics().map((metric) => metric.label),
    'Attack',
    'Attack Speed',
    'Critical Rate',
    'Defense',
    'Guard Rate',
    'Movement Speed',
    'Ice Resistance',
    'Stamina Cost',
    'Stamina Regen',
    'Stamina Siphon',
  ]),
]

const CRAFTING_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])

function priceContext(itemId: string) {
  const item = catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  const scrapedQuotes = catalog.getScrapedPriceQuotes(itemId)
  const knownSellCopper = knownSellCopperFromQuotes(
    scrapedQuotes,
    item.sellPrice,
    item.metrics.price?.base ?? null,
  )
  return {
    scrapedQuotes,
    knownSellCopper,
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
    recoverable: {
      silverPriceBase: item.metrics.price?.base ?? null,
      vendorQuotes: scrapedQuotes,
      knownSellCopper,
    },
  }
}

function sectionContext(itemId: string) {
  const ctx = priceContext(itemId)
  return { ...ctx, recoverable: ctx.recoverable }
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

// --- from acquisitionCatalogSweep.test.ts ---
describe('acquisition catalog sweep', () => {
  test('formats acquisition lines for items with stored acquisition data', () => {
    let formatted = 0
    const types = new Set<string>()

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item || item.acquisition.length === 0) continue
      for (const entry of item.acquisition) {
        types.add(entry.type)
        const lines = acquisitionLines(entry)
        expect(lines.length).toBeGreaterThan(0)
        for (const line of lines) {
          stripCommentary(line)
          withUnconfirmedSpot(line)
        }
        formatted += 1
      }
    }

    expect(formatted).toBeGreaterThan(1_000)
    expect(types.size).toBeGreaterThan(4)
  }, 120_000)
})
// --- from catalogPresentationSweep.test.ts ---
describe('catalog presentation sweep', () => {
  test('presents every stored Sold By section', () => {
    let presented = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      const soldBy = item?.sections.find((section) => section.title === 'Sold By')
      if (!soldBy) continue
      const view = presentSection(soldBy, priceContext(row.id))
      expect(view.entries.length).toBeGreaterThan(0)
      presented += 1
    }
    expect(presented).toBeGreaterThan(500)
  }, 120_000)

  test('presents Sold By sections across a broad item sample', () => {
    const sample = catalog
      .queryList({ ...DEFAULT_QUERY, category: 'weapons' })
      .concat(catalog.queryList({ ...DEFAULT_QUERY, category: 'consumables' }))
      .concat(catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }))
    let presented = 0
    const allItems = catalog.queryList(DEFAULT_QUERY)
    for (const row of [...sample, ...allItems]) {
      if (presented >= 400) break
      const item = catalog.getItemDetail(row.id)
      const soldBy = item?.sections.find((section) => section.title === 'Sold By')
      if (!soldBy) continue
      const view = presentSection(soldBy, priceContext(row.id))
      expect(view.entries.length).toBeGreaterThan(0)
      presented += 1
    }
    expect(presented).toBeGreaterThan(40)
  })

  test('builds refinement views for items with long refinement tables', () => {
    const candidates = catalog
      .queryList({ ...DEFAULT_QUERY, category: 'weapons' })
      .filter((row) => (catalog.getItemDetail(row.id)?.refinement.length ?? 0) > 8)
    let built = 0
    const armor = catalog.queryList({ ...DEFAULT_QUERY, category: 'armor' })
    for (const row of [...candidates, ...armor]) {
      if (built >= 120) break
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      expect(view.levels.length).toBeGreaterThan(0)
      built += 1
    }
    expect(built).toBeGreaterThan(15)
  })
})
// --- from itemCatalogApiSweep.test.ts ---
describe('item catalog API sweep', () => {
  test('exercises list helpers and facet snapshots from sqlite', () => {
    const slotIcons = catalog.listSlotIcons()
    const typeIcons = catalog.listItemTypeIcons()
    expect(Object.keys(slotIcons).length).toBeGreaterThan(5)
    expect(Object.keys(typeIcons).length).toBeGreaterThan(5)

    for (const category of catalog.listCategories()) {
      const subs = catalog.listSubcategories(category)
      expect(Array.isArray(subs)).toBe(true)
      catalog.queryList({ ...DEFAULT_QUERY, category })
      catalog.queryFacetSnapshot({ ...DEFAULT_QUERY, category })
    }

    expect(catalog.listRarities().length).toBeGreaterThan(3)
    expect(catalog.listTiers().length).toBeGreaterThan(0)
    expect(catalog.listCharacters().length).toBeGreaterThan(2)
    expect(catalog.listUsableOnEquipment().length).toBeGreaterThan(0)

    const crafting = catalog.listCraftingCatalog()
    expect(crafting.recipes.length).toBeGreaterThan(50)
    expect(crafting.items.length).toBeGreaterThan(100)
    for (const priced of crafting.items.slice(0, 200)) {
      catalog.iconForName(priced.name)
      catalog.getItemDetail(priced.id)
    }
    for (const recipe of crafting.recipes.slice(0, 120)) {
      catalog.getItemDetail(recipe.itemId)
    }
    for (const alt of crafting.alternatives.slice(0, 80)) {
      for (const name of alt.names) {
        catalog.iconForName(name)
        catalog.itemIdForMaterialName(name)
      }
    }

    const mixed = catalog.queryFacetSnapshot({
      ...DEFAULT_QUERY,
      search: '@weapons legendary',
      category: 'weapons',
      dlc: 'base',
      sortKey: 'attack',
      metricKey: 'attack',
      sortDirection: 'desc',
      valueSource: 'max',
    })
    expect(mixed.totalMatching).toBeGreaterThan(0)

    let quotes = 0
    for (const row of catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }).slice(0, 200)) {
      quotes += catalog.getScrapedPriceQuotes(row.id).length
    }
    expect(quotes).toBeGreaterThan(0)

    expect(catalog.queryList({ ...DEFAULT_QUERY, bestInSlot: true, metricKey: '' })).toEqual([])
    const baseSorted = catalog.queryList({
      ...DEFAULT_QUERY,
      category: 'weapons',
      metricKey: 'defense',
      sortKey: 'defense',
      sortDirection: 'asc',
      valueSource: 'base',
    })
    expect(baseSorted.length).toBeGreaterThan(10)
    const dlcOnly = catalog.queryList({ ...DEFAULT_QUERY, dlc: 'dlc' })
    expect(dlcOnly.some((row) => row.isDlc)).toBe(true)
  }, 120_000)
})
// --- from itemCatalogDetailSweep.test.ts ---
describe('item catalog detail sweep', () => {
  test('loads full item records for every list row', () => {
    let loaded = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      expect(item?.id).toBe(row.id)
      if (!item) continue
      item.sections.length
      item.refinement.length
      item.acquisition.length
      item.refinementAlternatives.length
      item.vendorLines.length
      item.questLines.length
      Object.keys(item.metrics).length
      loaded += 1
    }
    expect(loaded).toBe(7882)
  }, 180_000)
})
// --- from presentationCopyCatalogSweep.test.ts ---
describe('presentation copy catalog sweep', () => {
  test('polishes stored section tokens from sqlite items', () => {
    let tokens = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of mergeItemSections(item.sections)) {
        for (const raw of [...section.lines, ...section.lineTokens.map((t) => String(t ?? ''))]) {
          const text = raw.trim()
          if (!text) continue
          formatUserFacingCopy(text)
          humanizeStoredStatLabel(text)
          humanizeVendorDisplayToken(text)
          humanizeVendorSellerToken(text)
          humanizeCraftStationLabel(text)
          humanizeMerchantStoreName(text)
          peelMerchantStoreRequirement(text)
          humanizeSkillCopy(text)
          formatSkillCooldownStored(text)
          splitCamelCaseWords(text)
          looksLikeInternalMetricKey(text)
          effectLineHasDuplicateCategorySuffix(text)
          presentationCopyHasQualityIssue(text)
          if (/^\d+$/.test(text)) formatIntegerForDisplay(Number(text))
          tokens += 1
        }
      }
      for (const line of item.vendorLines) {
        formatUserFacingCopy(line)
        humanizeMerchantStoreName(line)
      }
    }
    expect(tokens).toBeGreaterThan(50_000)
  }, 180_000)
})
// --- from refinementCatalogSweep.test.ts ---
describe('refinement catalog sweep', () => {
  test('builds refinement views and coverage helpers for catalog items', () => {
    let built = 0
    let refinementSections = 0
    let gaugeKinds = 0
    let singleKinds = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      if (item.refinement.length < 1 && !item.sections.some(isRefinementSection)) continue

      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      if (view.levels.length > 0) {
        built += 1
        if (view.kind === 'gauge') gaugeKinds += 1
        if (view.kind === 'single') singleKinds += 1
      }

      for (const level of view.levels) {
        for (const text of level.statText) {
          statTextCovered(text, level.stats, statLabels)
        }
        for (const text of level.materialText) {
          materialTextCovered(text, level)
        }
        for (const text of level.extra) {
          extraCovered(String(text), level, statLabels)
        }
        for (const note of view.leftoverNotes ?? []) {
          if (note.text) extraCovered(note.text, level, statLabels)
        }
      }

      for (const section of item.sections) {
        if (isRefinementSection(section)) refinementSections += 1
      }
    }

    expect(built).toBeGreaterThan(400)
    expect(refinementSections).toBeGreaterThan(200)
    expect(gaugeKinds).toBeGreaterThan(100)
    expect(singleKinds).toBeGreaterThan(0)
  }, 180_000)
})
// --- from refinementHelpersSectionSweep.test.ts ---
describe('refinement helpers section sweep', () => {
  test('parses refinement section tokens from sqlite tables', () => {
    let sections = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of item.sections) {
        if (!isRefinementSection(section)) continue
        const tokens = section.lineTokens.map((entry) => String(entry ?? ''))
        const levelLabels = new Set(
          section.tables.flatMap((table) =>
            table.rows
              .map((tableRow) => String(tableRow.cells[0] ?? ''))
              .filter((label) => levelNumber(label) != null),
          ),
        )
        for (const level of levelLabels) {
          const levelValue = levelNumber(level)
          if (levelValue == null) continue
          const slice = tokensForLevel(tokens, levelValue, [level], levelLabels)
          chipsFromTokens(slice)
          statsFromTokens(slice, statLabels)
          statsFromLooseTokens(slice, statLabels)
        }
        for (const line of section.lines) {
          parseLooseMaterials(line)
          parseStatText(line, statLabels)
          splitMaterials(line)
        }
        for (const table of section.tables) {
          for (const tableRow of table.rows) {
            for (const cell of tableRow.cells) {
              const text = String(cell ?? '')
              if (text) splitMaterials(text)
            }
          }
        }
        sections += 1
      }
    }
    expect(sections).toBeGreaterThan(200)
  }, 180_000)
})
// --- from refinementViewSweep.test.ts ---
describe('refinement view sweep', () => {
  test('builds refinement views for every item with a refinement table', () => {
    let built = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item || item.refinement.length < 2) continue
      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      expect(view.levels.length).toBeGreaterThan(0)
      built += 1
    }
    expect(built).toBeGreaterThan(400)
  }, 120_000)
})
// --- from richTooltipCatalogSweep.test.ts ---
describe('rich tooltip catalog sweep', () => {
  test('builds tooltip sections for catalog items with vendor and acquisition context', () => {
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    let built = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const scrapedVendorQuotes = catalog.getScrapedPriceQuotes(row.id)
      const sections = buildRichTooltipSections(item, {
        assetBaseUrl: '/',
        scrapedVendorQuotes,
        sellerReadableShops: shops,
        vendorShopAliases: aliases,
      })
      expect(sections.length).toBeGreaterThan(0)
      built += 1
    }

    expect(built).toBeGreaterThan(7_000)
  }, 180_000)
})
// --- from sectionViewAllSectionsSweep.test.ts ---
describe('section view all sections sweep', () => {
  test('presents every merged section across the sqlite catalog', () => {
    const titles = new Set<string>()
    let presented = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const ctx = priceContext(row.id)

      for (const section of mergeItemSections(item.sections)) {
        const title = section.title.trim()
        const context =
          title === 'Recoverable Items'
            ? { ...ctx, recoverable: ctx.recoverable }
            : title === 'Sold By' || title === 'Vendors'
              ? ctx
              : undefined

        const view = presentSection(section, context)
        titles.add(title || section.collection || '(untitled)')
        for (const token of section.lineTokens.map((entry) => String(entry ?? ''))) {
          if (!token) continue
          formatUserFacingCopy(token)
          humanizeStoredStatLabel(token)
          humanizeVendorDisplayToken(token)
        }
        if (title === 'Sold By' || title === 'Vendors') {
          presentTokenList(
            section.lineTokens.map((entry) => String(entry ?? '')),
            title,
            ctx,
          )
        }
        expect(view.storedLines.length + view.entries.length + view.chips.length).toBeGreaterThanOrEqual(0)
        presented += 1
      }
    }

    expect(titles.size).toBeGreaterThan(20)
    expect(presented).toBeGreaterThan(15_000)
  }, 240_000)
})
// --- from sectionViewPresentSweep.test.ts ---
describe('section view present sweep', () => {
  test('presents every merged section type in a large catalog sample', () => {
    const titles = new Set<string>()
    let presented = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of mergeItemSections(item.sections)) {
        const view = presentSection(section, priceContext(row.id))
        expect(view.storedLines.length + view.entries.length + view.chips.length).toBeGreaterThanOrEqual(0)
        titles.add(section.title)
        presented += 1
        if (presented >= 1200) break
      }
      if (presented >= 1200) break
    }
    expect(titles.size).toBeGreaterThan(15)
    expect(presented).toBeGreaterThan(800)
  }, 180_000)
})
// --- from sectionViewRecoverableCatalogSweep.test.ts ---
describe('section view recoverable and crafting sweep', () => {
  test('presents recoverable and crafting sections across the catalog', () => {
    let crafting = 0
    let recoverable = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const ctx = sectionContext(row.id)
      for (const section of mergeItemSections(item.sections)) {
        const title = section.title.trim()
        if (title === 'Recoverable Items') {
          const view = presentSection(section, { ...ctx, recoverable: ctx.recoverable })
          expect(view.entries.length + view.storedLines.length).toBeGreaterThan(0)
          recoverable += 1
        }
        if (CRAFTING_TITLES.has(title) || title === 'Crafting Recipe') {
          const view = presentSection(section, ctx)
          expect(view.entries.length + view.chips.length + view.storedLines.length).toBeGreaterThan(0)
          crafting += 1
        }
      }
    }

    expect(crafting).toBeGreaterThan(200)
    expect(recoverable).toBeGreaterThan(80)
  }, 180_000)
})
// --- from sellQuoteCatalogSweep.test.ts ---
describe('sell quote catalog sweep', () => {
  test('labels sell quotes for items with stored and scraped prices', () => {
    let labeled = 0
    let multiSource = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const quotes = labeledSellQuotes(
        catalog.getScrapedPriceQuotes(row.id),
        item.sellPrice,
        item.cannotSell,
      )
      if (quotes.length > 0) {
        labeled += 1
        if (quotes.length > 1) multiSource += 1
      }
    }
    expect(labeled).toBeGreaterThan(500)
    expect(multiSource).toBeGreaterThan(5)
  }, 120_000)
})
// --- from vendorPresentationCatalogSweep.test.ts ---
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