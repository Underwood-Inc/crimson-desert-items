import { describe, expect, test } from 'vitest'
import type { FacetDimension } from '../../atoms/catalogFacets.ts'
import type { ListItem } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import { buildCatalogFilterSql, catalogFilterFromSql } from '../../plugs/sqlite/catalogFilterSql.ts'
import { queryFacetSnapshotAggregated } from '../../plugs/sqlite/facetSnapshotAggregate.ts'
import { openNodeSqlite } from '../../plugs/sqlite/nodeSqlite.ts'
import type { SqlClient } from '../../plugs/sqlite/sqlClient.ts'
import {
  atTokenHighlightValues,
  countHighlightMatches,
  extractHighlightPatterns,
  segmentHighlightText,
} from '../search/highlightPattern.ts'
import {
  clampColumnWidth,
  readColumnWidthsFromStorage,
  resetAllColumnWidths,
  resetColumnAtIndex,
  writeColumnWidthsToStorage,
  buildGridTemplateColumns,
} from '../ui/columnResize.ts'
import { CATALOG_COPY } from './catalogCopy.ts'
import { buildMetricComparison } from './compareItems.ts'
import { parseCraftingRecipeTokens } from './craftRecipeParse.ts'
import {
  detailSectionBadgeForSection,
  detailSectionBadgeLabel,
  detailSectionEntryCount,
  embeddedDetailSectionDefaultExpanded,
} from './embeddedDetailAccordion.ts'
import {
  buildListRows,
  buildResultSummary,
  buildResultSummaryHeadline,
  DEFAULT_QUERY,
  drillLevel,
  scopeItems,
  summarizeGroups,
  type ResultSummaryInput,
} from './queryItems.ts'
import { labeledRecoverablePrices } from './recoverablePricing.ts'
import { labeledSellQuotes } from './sellQuotePresentation.ts'
import { buildVendorShopAliasIndex, expandShopWithAliases } from './vendorShopAliasIndex.ts'

const dbPath = new URL('../../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

describe('facet snapshot agrees with SQL filtering', () => {
  const db = openNodeSqlite(dbPath)
  const count = (query: ItemQuery, exclude?: FacetDimension[]) =>
    db.get<{ total: number }>(
      `SELECT COUNT(DISTINCT i.id) AS total ${catalogFilterFromSql(buildCatalogFilterSql(query, { exclude }))}`,
      buildCatalogFilterSql(query, { exclude }).params,
    )!.total

  const queries: Array<Partial<ItemQuery>> = [
    { rarity: 'unrated' },
    { rarity: 'Rare', character: 'unrestricted' },
    { character: 'Kliff', dlc: 'dlc' },
    { dlc: 'base', quest: 'quest' },
    { quest: 'other', acquisitionStatus: 'unknown' },
    { category: 'abyss_gear', usableOn: 'Bow' },
    { category: 'weapons', subcategory: '__none__' },
    { subcategory: 'Helm', character: 'Damiane' },
    { search: 'zzzz-no-match' },
  ]

  test.each(queries)('counts the same matches for %o', (patch) => {
    const query = { ...DEFAULT_QUERY, ...patch }
    const snapshot = queryFacetSnapshotAggregated(db, query, query.search)
    expect(snapshot.totalMatching).toBe(count(query))
  })

  test('omits excluded dimensions from the clause', () => {
    const query = { ...DEFAULT_QUERY, rarity: 'Rare', character: 'Kliff' as const, dlc: 'dlc' as const, quest: 'quest' as const }
    expect(count(query, ['rarity', 'character', 'dlc', 'quest'])).toBe(count(DEFAULT_QUERY))
  })
})

const listItem = (id: string, extra: Partial<ListItem> = {}): ListItem =>
  ({
    id,
    category: 'weapons',
    categoryLabel: 'Weapons',
    subcategory: 'Sword',
    slotLabel: 'Sword',
    rarity: null,
    tier: null,
    metrics: {},
    ...extra,
  }) as ListItem

describe('list grouping', () => {
  const items = [
    listItem('a'),
    listItem('b', { rarity: 'Rare', tier: 'Fine' }),
    listItem('c', { slotLabel: 'Bow', subcategory: 'Bow', rarity: 'Mythic' }),
    listItem('d', { category: 'armor', categoryLabel: 'Armor', subcategory: null, rarity: 'Rare' }),
  ]

  test('ranks within slot groups or across the whole list', () => {
    const grouped = buildListRows(items.slice(0, 3), { ...DEFAULT_QUERY, bestInSlot: true })
    expect(grouped.filter((row) => row.kind === 'group').map((row) => (row as { count: number }).count)).toEqual([2, 1])
    expect(buildListRows(items, { ...DEFAULT_QUERY, bestInSlot: true, groupBySlot: false })[1]).toMatchObject({ rank: 2 })
    expect(buildListRows([], { ...DEFAULT_QUERY, bestInSlot: true })).toEqual([])
  })

  test('scopes and summarizes by drill level', () => {
    const drill = { category: 'weapons', slot: null, itemType: null }
    expect(drillLevel(drill)).toBe('slot')
    expect(drillLevel({ ...drill, slot: 'Sword' })).toBe('itemType')
    expect(drillLevel({ ...drill, slot: 'Sword', itemType: '' })).toBe('items')
    expect(drillLevel({ ...drill, category: null })).toBe('category')
    expect(scopeItems(items, { ...drill, itemType: 'Fine' }).map((item) => item.id)).toEqual(['b'])
    expect(scopeItems(items, { category: null, slot: null, itemType: null }, { category: 'armor', subcategory: 'all' })).toHaveLength(1)
    expect(summarizeGroups(items, 'itemType').map((group) => group.count)).toEqual(expect.arrayContaining([3, 1]))
    expect(summarizeGroups(items, 'category')[1]).toMatchObject({ label: 'Weapons', unrated: 1 })
    expect(summarizeGroups(items, 'slot').length).toBeGreaterThan(1)
  })

  test('summarizes filter results in singular and plural', () => {
    const input: ResultSummaryInput = {
      catalogCount: 10,
      matchedFilters: 2,
      listed: 1,
      withMetric: 1,
      metricLabel: 'Attack',
      valueSourceLabel: 'max',
      bestInSlot: true,
      bestInSlotSuspended: false,
      groupBySlot: true,
      slotGroupCount: 1,
    }
    const summary = buildResultSummary(input).join(' ')
    expect(summary).toContain('1 item was excluded')
    expect(summary).toContain('1 listed item into 1 slot group.')
    const plural = buildResultSummary({ ...input, matchedFilters: 1, listed: 3, slotGroupCount: 2, bestInSlotSuspended: true }).join(' ')
    expect(plural).toContain('1 item matches')
    expect(plural).toContain(CATALOG_COPY.bestInSlotSuspendedNoMetrics)
    expect(plural).toContain('clear the search')
    expect(buildResultSummary({ ...input, listed: 0 })).toEqual([])
    expect(buildResultSummaryHeadline(input)).toContain('1 of 2 shown')
    expect(buildResultSummaryHeadline({ ...input, listed: 2 })).toContain('2 of 10 shown')
    expect(buildResultSummaryHeadline({ ...input, listed: 10, matchedFilters: 10 })).toBe('Filter summary')
  })
})

describe('recoverable and sell prices', () => {
  const vendor = (value: number) => [{ kind: 'vendor' as const, label: 'Iron Equipment Shop', value, text: String(value), currency: 'copper' as const }]
  const price = (shop: string, token: string | number, vendorCopper: number | null, sell: number | null) =>
    labeledRecoverablePrices(shop, token, {
      silverPriceBase: null,
      vendorQuotes: vendorCopper == null ? [] : vendor(vendorCopper),
      knownSellCopper: sell,
    }).map((entry) => entry.copper)

  test('prefers the most plausible buyback amount', () => {
    expect(price('Iron Equipment Shop', 'free', null, null)).toEqual([])
    expect(price('Iron Equipment Shop', '1.5', 5000, 10)).toEqual([5000])
    expect(price('Iron Equipment Shop', 120, 5000, 10)).toEqual([5000])
    expect(price('Iron Equipment Shop', '120', 120, 10)).toEqual([120])
    expect(price('Iron Equipment Shop', '2', 200, 10)).toEqual([200])
    expect(price('Iron Equipment Shop', '150', 200, 10)).toEqual([150])
    expect(price('Iron Equipment Shop', '3', 200, 10)).toHaveLength(1)
    expect(price('Iron Equipment Shop', 5, 5, 10)).toEqual([5])
    expect(price('Elsewhere', '900', null, 77)).toEqual([77])
    expect(price('Elsewhere', '900', null, null)).toEqual([900])
    expect(price('Elsewhere', '1,000.5', null, null)).toHaveLength(1)
    expect(price('Elsewhere', Number.NaN, null, null)).toEqual([])
  })

  test('labels distinct sell sources and merges agreeing ones', () => {
    const thgl = (value: number) => ({ kind: 'sell' as const, label: 'th.gl PRICE', value, text: '', currency: 'copper' as const })
    expect(labeledSellQuotes([thgl(5)], 5, true)).toEqual([])
    expect(labeledSellQuotes([thgl(5), thgl(5)], null, false)).toEqual([{ label: 'Sell price', copper: 5, source: 'th.gl' }])
    expect(labeledSellQuotes([thgl(5)], 900, false).map((row) => row.label)).toEqual(['Sell price (th.gl)', 'Sell price (stored)'])
    expect(labeledSellQuotes([], '1,200', false)).toEqual([expect.objectContaining({ copper: 1200 })])
    expect(labeledSellQuotes([], 'n/a', false)).toEqual([])
    expect(labeledSellQuotes([], null, false)).toEqual([])
  })
})

describe('vendor shop aliases', () => {
  test('maps short shop names to the seller\u2019s long names', () => {
    const rows = [
      { lines_json: 'broken' },
      { lines_json: null },
      { lines_json: '[1]' },
      { lines_json: JSON.stringify(['Al', 'Vale Equipment', '5', 'Al', 'Vale Equipment Shop', '5']) },
      { lines_json: JSON.stringify(['Bo', 'Hill Leather', '5', 'Bo', 'Hill Tanner', '5']) },
      { lines_json: JSON.stringify(['Cy', 'Camp Equipment', '5', 'Cy', 'Camp Outfitter', '5']) },
      { lines_json: JSON.stringify(['Di', 'Old BlackMarket', '5', 'Di', 'Saltroad Smuggler', '5']) },
      { lines_json: JSON.stringify(['Ed', 'Vale Cook', '5', 'Ed', 'Vale Grocer\u2019s Shop', '5']) },
    ]
    const aliases = buildVendorShopAliasIndex({ all: () => rows } as unknown as SqlClient)
    expect(expandShopWithAliases('Vale Equipment', aliases)).toBe('Vale Equipment Shop')
    expect(expandShopWithAliases('Nowhere', aliases)).toBe('Nowhere')
    expect(expandShopWithAliases('  ', aliases)).toBe('')
  })
})

describe('accordion badges', () => {
  test('counts entries with a noun per section type', () => {
    expect(detailSectionBadgeLabel('Crafting', 1)).toBe('1 recipe')
    expect(detailSectionBadgeLabel(CATALOG_COPY.mapPoints, 2)).toBe('2 points')
    expect(detailSectionBadgeLabel(CATALOG_COPY.mapPoints, 1)).toBe('1 point')
    expect(detailSectionBadgeLabel('NPC Trust Rewards', 1)).toBe('1 NPC')
    expect(detailSectionBadgeLabel('Dropped By', 2)).toBe('2 sources')
    expect(detailSectionBadgeLabel('Dispatch Operations', 1)).toBe('1 operation')
    expect(detailSectionBadgeLabel('Can be crafted into', 1)).toBe('1 recipe')
    expect(detailSectionBadgeLabel('Notes', 3)).toBe('3')
    expect(detailSectionBadgeLabel('Notes', 0)).toBeNull()
    expect(detailSectionEntryCount({ title: 'x', kind: 'list', items: [] })).toBeNull()
    expect(detailSectionEntryCount({ title: 'x', kind: 'table', rows: [['a']] })).toBe(1)
    expect(detailSectionEntryCount({ title: 'x', kind: 'table', rows: [] })).toBeNull()
    expect(detailSectionBadgeForSection({ title: 'x', kind: 'text', accordionBadge: 'new' })).toBe('new')
    expect(detailSectionBadgeForSection({ title: 'x', kind: 'text' })).toBeNull()
    expect(embeddedDetailSectionDefaultExpanded('Anything else')).toBe(true)
  })
})

describe('compare model', () => {
  test('ranks lower-is-better metrics and fills gaps', () => {
    const record = (id: string, metrics: Record<string, number>) =>
      ({ id, name: id, effects: id === 'a' ? [{ name: 'Glow' }] : [], metrics: Object.fromEntries(Object.entries(metrics).map(([key, max]) => [key, { base: max, max }])) }) as unknown as ItemRecord
    const model = buildMetricComparison(
      [record('a', { weight: 1, mystery: 2 }), record('b', { weight: 5 })],
      new Map([['weight', { key: 'weight', label: 'Weight', unit: 'flat', group: 'gear', higherIsBetter: false, itemCount: 2 }]]),
      'a',
    )
    const weight = model.rows.find((row) => row.key === 'weight')!
    expect(weight.cells.map((cell) => cell.tone)).toEqual(['better', 'worse'])
    const mystery = model.rows.find((row) => row.key === 'mystery')!
    expect(mystery.label).toBe('mystery')
    expect(mystery.cells[1]!.text).toBe('—')
  })
})

describe('highlighting and column widths', () => {
  test('merges overlapping hits and drops duplicate or empty terms', () => {
    const patterns = extractHighlightPatterns('"iron" iron ron iro* IRO* | * @', { isCompleteAtToken: () => true })
    expect(patterns.filter((pattern) => pattern.kind === 'prefix')).toEqual([{ kind: 'prefix', value: 'iro' }])
    expect(countHighlightMatches('', patterns)).toBe(0)
    expect(countHighlightMatches('Iron iron', patterns)).toBe(2)
    expect(segmentHighlightText('nothing', patterns)).toEqual([{ kind: 'plain', text: 'nothing' }])
    expect(segmentHighlightText('Iron ore', patterns)[0]).toEqual({ kind: 'mark', text: 'Iron' })
    expect(extractHighlightPatterns('  ')).toEqual([])
    const facets = [{ label: 'Weapons', aliases: ['weapons', ' '] }] as Parameters<typeof atTokenHighlightValues>[1]
    expect(atTokenHighlightValues('!!', facets)).toEqual([])
    expect(atTokenHighlightValues('Weapons', facets)).toEqual(['Weapons', 'weapons'])
    expect(extractHighlightPatterns('@weapons @none', { facets }).map((pattern) => pattern.value)).toEqual(['Weapons'])
  })

  test('clamps, resets, and survives corrupt storage', () => {
    const specs = [{ id: 'a', label: 'A', defaultWidthPx: 100 }]
    expect(clampColumnWidth(Number.NaN, specs[0]!)).toBe(100)
    expect(clampColumnWidth(1, specs[0]!)).toBeGreaterThan(1)
    expect(clampColumnWidth(100_000, specs[0]!)).toBeLessThan(100_000)
    expect(resetColumnAtIndex([150], 3, specs)).toEqual([150])
    expect(resetAllColumnWidths(specs)).toEqual([100])
    const stored = (value: string | null) => readColumnWidthsFromStorage('t', 'k', specs, { getItem: () => value })
    expect(stored('{}')).toEqual([100])
    expect(stored('["x"]')).toEqual([100])
    expect(stored('[')).toEqual([100])
    expect(stored('[150]')).toEqual([150])
    expect(readColumnWidthsFromStorage('t', 'k', specs, null)).toEqual([100])
    writeColumnWidthsToStorage('t', 'k', [1], null)
    expect(buildGridTemplateColumns(0, [10])).toBe('10px')
  })

  test('marks a recipe incomplete when materials are missing or malformed', () => {
    expect(parseCraftingRecipeTokens('i', 't', ['Crafted at', 'Forge']).parseComplete).toBe(false)
    expect(parseCraftingRecipeTokens('i', 't', ['Materials']).parseComplete).toBe(false)
    expect(parseCraftingRecipeTokens('i', 't', ['Materials', 'Any', 'x', 'Wood', 'Oak']).parseComplete).toBe(false)
    expect(parseCraftingRecipeTokens('i', 't', ['Materials', 'Iron', 2]).ingredients).toHaveLength(1)
  })
})
