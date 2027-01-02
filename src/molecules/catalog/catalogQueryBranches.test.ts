import { describe, expect, test } from 'vitest'
import type { CatalogFacetSnapshot } from '../../atoms/catalogFacets.ts'
import type { ListItem } from '../../atoms/catalogList.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { buildSearchClause, compileFtsQuery } from '../../plugs/sqlite/searchSql.ts'
import type { SqlClient } from '../../plugs/sqlite/sqlClient.ts'
import {
  dropIncompleteAtToken,
  matchesSearchQuery,
  matchesSearchQueryFields,
  parseSearchQuery,
  readActiveAtToken,
  replaceActiveAtToken,
} from '../search/parseSearchQuery.ts'
import { buildNarrowedFilterSelects, narrowFacetLists } from './catalogFacetOptions.ts'
import {
  applyBestInSlotToggle,
  applyMetricChange,
  hasActiveCatalogFilters,
  reconcileCatalogQuery,
  resolveBestInSlotUi,
} from './catalogFilterState.ts'
import {
  buildCatalogLocationHash,
  parseCatalogRestoreFromLocation,
  parseItemIdFromLocation,
  snapshotFromHistoryState,
} from './catalogUrlState.ts'
import {
  defaultBestInSlotMetricKey,
  mergeCategoryMetricPatch,
  resolveEffectiveCatalogQuery,
} from './categoryMetricQuery.ts'
import {
  displayUserFacingLabel,
  formatEffectLine,
  resolvedSectionTitle,
  textHasNoRawInternalCode,
} from './internalCodeLabel.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from './queryItems.ts'
import { buildLevelPaths, chipMultisetSignature, levelHasPathChoices } from './refinementPathPresentation.ts'
import type { RefinementLevelView } from './refinementTypes.ts'
import {
  buildSellerReadableShopIndex,
  sellerForReadableShop,
} from './sellerReadableShopIndex.ts'
import {
  parseStoredPrice,
  parseVendorPriceQuotes,
  soldByCatalogTokenToCopper,
} from './storedPriceTokens.ts'

const metric = (key: string, itemCount = 1): MetricDefinition => ({
  key,
  label: key.toUpperCase(),
  unit: 'flat',
  group: 'combat',
  higherIsBetter: true,
  itemCount,
})

const item = (slotLabel: string, metrics: Record<string, number> = {}): ListItem =>
  ({
    slotLabel,
    metrics: Object.fromEntries(Object.entries(metrics).map(([key, value]) => [key, { base: value, max: value }])),
  }) as unknown as ListItem

const facetSnapshot = (counts: Partial<Record<string, Record<string, number>>> = {}): CatalogFacetSnapshot => ({
  counts: Object.fromEntries(
    ['category', 'subcategory', 'rarity', 'metric', 'character', 'dlc', 'quest', 'acquisitionStatus', 'usableOn'].map(
      (key) => [key, new Map(Object.entries(counts[key] ?? {}))],
    ),
  ),
}) as unknown as CatalogFacetSnapshot

describe('facet option lists', () => {
  const all = {
    categories: ['weapons', 'armor'],
    subcategories: ['Sword', 'Axe'],
    metrics: [metric('attack'), metric('defense')],
    characters: ['Kliff', 'Damiane', 'Oongka'],
    usableOnEquipment: ['Bow'],
  }

  test('offers only values that have matches, with counts', () => {
    const snapshot = facetSnapshot({
      category: { weapons: 2 },
      subcategory: { Sword: 2, '': 1 },
      rarity: { Rare: 1, '': 3 },
      metric: { attack: 1 },
      character: { Kliff: 1, Damiane: 2, Oongka: 3, __unrestricted__: 4 },
      dlc: { dlc: 1, base: 2 },
      quest: { quest: 1, other: 2 },
      acquisitionStatus: { unknown: 1 },
      usableOn: { Bow: 1 },
    })
    const lists = narrowFacetLists(all, snapshot)
    expect(lists.categories).toEqual(['weapons'])
    const selects = buildNarrowedFilterSelects({
      lists,
      snapshot,
      categoryImages: { weapons: 'w.png' },
      categoryImageUrl: (icon) => `/icons/${icon}`,
    })
    expect(selects.category[1]).toMatchObject({ value: 'weapons', imageUrl: '/icons/w.png' })
    expect(selects.character.map((option) => option.label)).toEqual([
      'All characters',
      'Kliff (1)',
      'Damiane (2)',
      'Oongka (3)',
      'Unrestricted (4)',
    ])
    expect(selects.dlc.map((option) => option.label)).toEqual(['All items', 'DLC only (1)', 'Base game (2)'])
    expect(selects.quest.map((option) => option.value)).toEqual(['all', 'quest', 'other'])
    expect(selects.rarity.at(-1)!.value).toBe('unrated')
    expect(selects.subcategory).toHaveLength(3)
  })

  test('drops empty facets and marks missing category art', () => {
    const snapshot = facetSnapshot({ category: { armor: 1 } })
    const selects = buildNarrowedFilterSelects({ lists: narrowFacetLists(all, snapshot), snapshot })
    expect(selects.category[1]).toMatchObject({ value: 'armor', imageUrl: null })
    expect(selects.category[1]).toHaveProperty('missingImageText')
    for (const key of ['character', 'dlc', 'quest', 'rarity', 'subcategory'] as const) {
      expect(selects[key]).toHaveLength(1)
    }
  })
})

describe('filter reconciliation', () => {
  test('clears filters that no longer match and explains why', () => {
    const query = {
      ...DEFAULT_QUERY,
      category: 'armor',
      subcategory: 'Helm',
      rarity: 'Epic',
      usableOn: 'Bow',
      metricKey: 'attack',
      sortKey: 'attack',
      bestInSlot: true,
      groupBySlot: true,
    }
    const result = reconcileCatalogQuery(query, facetSnapshot(), [item('Head')], [metric('attack')])
    expect(result.query).toMatchObject({ category: 'all', rarity: 'all', usableOn: 'all', metricKey: '', sortKey: 'name', bestInSlot: false, groupBySlot: false })
    expect(result.notes).toHaveLength(5)
  })

  test('picks a best-in-slot metric when one exists', () => {
    const result = reconcileCatalogQuery(
      { ...DEFAULT_QUERY, bestInSlot: true, metricKey: '', rarity: 'unrated', subcategory: 'all' },
      facetSnapshot({ rarity: { '': 1 } }),
      [item('Head', { attack: 1 })],
      [metric('attack'), metric('defense')],
    )
    expect(result.query).toMatchObject({ bestInSlot: true, metricKey: 'attack', rarity: 'unrated' })
    expect(hasActiveCatalogFilters(result.query)).toBe(true)
    expect(hasActiveCatalogFilters({ ...DEFAULT_QUERY, subcategory: 'x' })).toBe(true)
  })

  test('describes when grouping by slot is useless', () => {
    const one = resolveBestInSlotUi([item('Head', { attack: 1 })], [metric('attack')], { ...DEFAULT_QUERY, bestInSlot: true })
    expect(one.groupBySlotReason).toContain('Only one slot')
    expect(resolveBestInSlotUi([item('Head')], [metric('attack')], DEFAULT_QUERY).disabled).toBe(true)
  })

  test('toggles best-in-slot and metric selection', () => {
    expect(applyBestInSlotToggle(DEFAULT_QUERY, false, [], [])).toEqual({ bestInSlot: false })
    expect(applyBestInSlotToggle({ ...DEFAULT_QUERY, metricKey: '' }, true, [], [])).toEqual({ bestInSlot: false })
    expect(applyBestInSlotToggle({ ...DEFAULT_QUERY, metricKey: 'attack' }, true, [], [])).toMatchObject({ sortKey: 'attack' })
    expect(applyMetricChange('', { ...DEFAULT_QUERY, bestInSlot: true })).toMatchObject({ bestInSlot: false, sortKey: 'name' })
    expect(applyMetricChange('', DEFAULT_QUERY)).toMatchObject({ sortKey: 'name', sortDirection: 'asc' })
    expect(applyMetricChange('attack', DEFAULT_QUERY)).toMatchObject({ sortKey: 'attack', sortDirection: 'desc' })
  })
})

describe('category metric patches', () => {
  const metrics = [metric('attack', 2), metric('health', 1), metric('alpha', 2)]
  const counts = { mounts: { health: 1, attack: 3 }, weapons: { attack: 2, alpha: 2 } }

  test('replaces metrics that are invalid in the next category', () => {
    const current = { ...DEFAULT_QUERY, metricKey: 'alpha', bestInSlot: true }
    expect(mergeCategoryMetricPatch(current, { category: 'mounts' }, metrics, counts)).toMatchObject({ metricKey: 'health', sortKey: 'health' })
    expect(mergeCategoryMetricPatch(current, { category: 'empty' }, metrics, counts)).toMatchObject({ metricKey: '', sortKey: 'name' })
    expect(mergeCategoryMetricPatch({ ...current, bestInSlot: false, metricKey: '' }, { category: 'all' }, metrics, counts)).toEqual({ category: 'all' })
    expect(mergeCategoryMetricPatch({ ...current, bestInSlot: false, metricKey: 'gone' }, { category: 'weapons' }, metrics, counts)).toMatchObject({ metricKey: 'alpha' })
    expect(mergeCategoryMetricPatch(current, { search: 'x' }, metrics, counts)).toEqual({ search: 'x' })
  })

  test('suspends best-in-slot when the category cannot rank', () => {
    const query = { ...DEFAULT_QUERY, bestInSlot: true, category: 'empty', metricKey: 'attack' }
    expect(resolveEffectiveCatalogQuery(query, metrics, counts).bestInSlotSuspended).toBe(true)
    expect(resolveEffectiveCatalogQuery({ ...query, category: 'all' }, metrics, counts).bestInSlotSuspended).toBe(false)
    expect(defaultBestInSlotMetricKey(metrics, counts, 'all')).toBe('alpha')
    expect(defaultBestInSlotMetricKey(metrics, counts, 'empty')).not.toBe('')
  })
})

describe('catalog location state', () => {
  test('round-trips every query field through the hash', () => {
    const query = {
      ...DEFAULT_QUERY,
      search: 'iron',
      category: 'weapons',
      subcategory: 'Sword',
      rarity: 'Rare',
      usableOn: 'Bow',
      character: 'Kliff' as const,
      dlc: 'dlc' as const,
      quest: 'quest' as const,
      acquisitionStatus: 'unknown' as const,
      metricKey: 'attack',
      valueSource: 'base' as const,
      sortKey: 'attack',
      sortDirection: 'desc' as const,
      bestInSlot: true,
      groupBySlot: false,
    }
    const hash = buildCatalogLocationHash({
      query,
      drill: { category: 'weapons', slot: 'Sword', itemType: 'Blade' },
      scrollY: 12.4,
      searchDraft: 'iron',
    })
    expect(parseCatalogRestoreFromLocation(hash)).toMatchObject({ query, scrollY: 12, searchDraft: 'iron' })
  })

  test('fills the query from the drill path and rejects unrelated hashes', () => {
    expect(parseCatalogRestoreFromLocation('#catalog')).toBeNull()
    expect(parseCatalogRestoreFromLocation('#other?x=1')).toBeNull()
    const restored = parseCatalogRestoreFromLocation('#catalog?drillCategory=armor&drillSlot=Helm&scrollY=abc&bestInSlot=true')
    expect(restored!.query).toMatchObject({ category: 'armor', subcategory: 'Helm', bestInSlot: true })
    expect(restored!.scrollY).toBe(0)
    expect(buildCatalogLocationHash({ query: DEFAULT_QUERY, drill: EMPTY_DRILL, scrollY: 0, searchDraft: '' })).toBe('')
  })

  test('reads item ids and history snapshots', () => {
    expect(parseItemIdFromLocation('#item=a%20b', '')).toBe('a b')
    expect(parseItemIdFromLocation('#/item/x%2Fy', '')).toBe('x/y')
    expect(parseItemIdFromLocation('', '?item=q')).toBe('q')
    expect(snapshotFromHistoryState(null)).toBeNull()
    expect(snapshotFromHistoryState({ catalogRestore: {} })).toBeNull()
    expect(snapshotFromHistoryState({ catalogRestore: { query: { search: 'z' } } })).toMatchObject({ searchDraft: 'z', scrollY: 0 })
  })
})

describe('labels', () => {
  test('never shows internal codes', () => {
    expect(displayUserFacingLabel('store_iron_hut')).toBe('Iron Hut')
    expect(displayUserFacingLabel('sustain')).toBe('Sustain')
    expect(displayUserFacingLabel('unknown')).toBe('Unknown')
    expect(displayUserFacingLabel('catalog_2')).toBe('Stats')
    expect(textHasNoRawInternalCode(' ')).toBe(true)
    expect(textHasNoRawInternalCode('a_b')).toBe(false)
    expect(formatEffectLine('Guard', null)).toBe('Guard')
    expect(formatEffectLine('Guard (Utility)', 'utility')).toBe('Guard (Utility)')
    expect(formatEffectLine('Guard (utility)', 'utility')).toBe('Guard (utility)')
    expect(formatEffectLine('Guard', 'utility')).toBe('Guard (Utility)')
  })

  test('titles sections from stored title or collection', () => {
    const section = (title: string, collection: string, lineTokens: string[] = []) => ({
      title,
      collection,
      lineTokens,
      lines: [],
      tables: [],
      links: [],
    })
    expect(resolvedSectionTitle(section('', 'catalog_1'))).toBe('Stats')
    expect(resolvedSectionTitle(section('', ''))).toBe('Stats')
    expect(resolvedSectionTitle(section('', 'pets', ['Health', 'Stamina']))).toBe('Stats')
    expect(resolvedSectionTitle(section('catalog_9', 'x'))).toBe('Catalog 9')
    expect(resolvedSectionTitle(section('Dispatch Operations (3)', 'x'))).toBe('Dispatch Operations')
  })
})

describe('refinement paths', () => {
  const copy = {
    materialsPath: 'Materials',
    duplicateGearPath: 'Duplicate gear',
    alternativePath: 'Alternative',
    refinementStep: (from: string, to: string) => `${from}>${to}`,
  }
  const chip = (name: string, quantity: string) => ({ name, quantity }) as RefinementLevelView['materials'][number]
  const level = (extra: Partial<RefinementLevelView>): RefinementLevelView =>
    ({
      level: 2,
      label: '+2',
      reachedFrom: null,
      materials: [],
      materialText: [],
      materialSets: [],
      alternatives: [],
      ...extra,
    }) as RefinementLevelView

  test('separates primary, alternate, duplicate-gear, and other paths', () => {
    const alternative = (label: string, name = 'Ore') => ({ label, chips: [chip(name, '×2')], stored: [name] })
    const paths = buildLevelPaths(
      level({
        reachedFrom: '+1',
        materials: [chip('Iron', '3'), chip('', '1'), chip('Iron', 'some')],
        materialSets: [{ chips: [chip('Coal', '1')], stored: ['Coal'] }],
        alternatives: [
          alternative('Alt'),
          alternative('Duplicate'),
          alternative('Material set'),
          alternative('Other way'),
          alternative('Other way'),
          alternative(' ', 'Wood'),
        ],
      }),
      copy,
    )
    expect(paths.stepLabel).toBe('+1>+2')
    expect(paths.primary!.chips).toHaveLength(3)
    expect(paths.alternateMaterialSets.map((entry) => entry.title)).toEqual(['Material set'])
    expect(paths.duplicateGearOptions).toHaveLength(1)
    expect(paths.otherOptions.map((entry) => entry.title)).toEqual(['Other way', 'Alternative'])
    expect(levelHasPathChoices(paths)).toBe(true)
    expect(chipMultisetSignature([chip('B', 'x'), chip('a', '2,000')])).toBe('a×2000|b×1')
  })

  test('promotes the first material set when no direct materials exist', () => {
    const promoted = buildLevelPaths(level({ materialSets: [{ chips: [chip('Coal', '1')], stored: ['Coal'] }] }), copy)
    expect(promoted).toMatchObject({ stepLabel: '+2', primary: { title: 'Materials' } })
    expect(levelHasPathChoices(promoted)).toBe(false)
    expect(buildLevelPaths(level({}), copy).primary).toBeNull()
  })
})

describe('search parsing and SQL', () => {
  test('tracks the @ token being typed', () => {
    expect(readActiveAtToken('abc')).toBeNull()
    expect(readActiveAtToken('x @"Chest')).toEqual({ start: 2, text: 'Chest' })
    expect(dropIncompleteAtToken('iron @we', () => false)).toBe('iron')
    expect(dropIncompleteAtToken('iron @we', () => true)).toBe('iron @we')
    expect(replaceActiveAtToken('iron', '@a')).toBe('iron @a ')
    expect(replaceActiveAtToken('', '@a')).toBe('@a ')
    expect(replaceActiveAtToken('iron @w', '@weapons')).toBe('iron @weapons ')
  })

  test('parses quoted, unterminated, and empty tokens', () => {
    expect(parseSearchQuery('@"Chest Armor" @"" @"open end').atTokens).toEqual(['Chest Armor', 'open end'])
    expect(parseSearchQuery('@" ').atTokens).toEqual([])
    expect(parseSearchQuery('@ "a b" | |').exactPhrases).toEqual(['a b'])
    expect(matchesSearchQuery('iron sword', '')).toBe(true)
    expect(matchesSearchQuery('iron sword', '"gold"')).toBe(false)
    expect(matchesSearchQuery('iron sword', '"iron"')).toBe(true)
    expect(matchesSearchQuery('iron sword', 'swo* | gold')).toBe(true)
    expect(matchesSearchQuery('iron sword', '*')).toBe(false)
    expect(matchesSearchQueryFields({ a: 'Iron', b: undefined, c: '' }, 'iron')).toBe(true)
  })

  test('builds FTS and LIKE clauses for punctuation-only and prefix terms', () => {
    expect(compileFtsQuery('')).toBeNull()
    expect(compileFtsQuery('!!')).toBeNull()
    expect(compileFtsQuery('!* ab*')).toBe('ab*')
    expect(compileFtsQuery('a | b')).toBe('("a" OR "b")')
    expect(buildSearchClause('')).toBeNull()
    expect(buildSearchClause('!!')!.sql).not.toContain('MATCH')
    expect(buildSearchClause('"exact phrase"')!.sql).toContain('MATCH')
    expect(buildSearchClause('@!!!')!.sql).toContain('1 = 0')
    const mixed = buildSearchClause('"a b" @weapons iron* | @rare !!')!
    expect(mixed.sql).toContain(' OR ')
    expect(mixed.sql.split('?').length - 1).toBe(mixed.params.length)
  })
})

describe('stored prices and sellers', () => {
  test('parses quotes and converts sold-by tokens', () => {
    expect(parseVendorPriceQuotes(['Iron Hut', 250, 'show all 3', 5, '9', 'Vale Hut', '1.5'])).toEqual([
      { value: 250, text: '250', label: 'Iron Hut' },
      { value: 1.5, text: '1.5', label: 'Vale Hut' },
    ])
    expect(parseStoredPrice('')).toBeNull()
    expect(parseStoredPrice(Number.NaN)).toBeNull()
    expect(parseStoredPrice('1,200')).toBe(1200)
    expect(soldByCatalogTokenToCopper(undefined, null)).toBeNull()
    expect(soldByCatalogTokenToCopper('abc', null)).toBeNull()
    expect(soldByCatalogTokenToCopper(5, null)).not.toBeNull()
    expect(soldByCatalogTokenToCopper('2', 200)).toBe(200)
    expect(soldByCatalogTokenToCopper('150', 150)).toBe(150)
  })

  test('indexes the most specific readable shop per seller', () => {
    const rows = [
      { lines_json: 'not json' },
      { lines_json: null },
      { lines_json: JSON.stringify(['Bo', 'Iron Equipment Shop', 5]) },
      { lines_json: JSON.stringify(['AnnVale Equipment Shop12', ' ']) },
      { lines_json: JSON.stringify(['Cy', 'Cy General', 'Di', 'Old Tavern Tavern']) },
    ]
    const db = { all: () => rows } as unknown as SqlClient
    const index = buildSellerReadableShopIndex(db)
    expect([...index.keys()]).not.toContain('Di')
    const [seller, shop] = [...index][0]!
    expect(sellerForReadableShop(shop, index)).toBe(seller)
    expect(sellerForReadableShop('Nowhere', index)).toBe('')
  })
})
