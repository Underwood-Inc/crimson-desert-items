import { describe, expect, test } from 'vitest'
import type { CraftingItemPrice, ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { Acquisition } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import {
  buildPresentedValueFromText,
  buildRadarScaleTooltipCopy,
  directionToCue,
  presentCatalogMetrics,
  presentCompareMetricBoard,
  presentRefinementStats,
  presentStatChips,
} from '../item/statPresentation.ts'
import { acquisitionLines, withUnconfirmedSpot } from './acquisitionText.ts'
import { buildCraftProfitRows, sortCraftProfitRows, summarizeCraftProfits } from './craftingCost.ts'
import {
  narrowCraftMaterialMatches,
  sharedBuy,
  sharedBuyCopper,
  sharedCopperSell,
  sharedCopperVendor,
  sharedListedCopper,
  sharedVendor,
} from './craftMaterialPricing.ts'
import {
  formatIntegerForDisplay,
  formatSkillCooldownStored,
  humanizeMerchantStoreName,
  humanizeStoredStatLabel,
  peelMerchantStoreRequirement,
} from './presentationCopy.ts'
import {
  presentCraftingGuideView,
  presentCraftingRecipeView,
  presentCraftingTableView,
} from './vendorCraftingPresentation.ts'

const scraped = (kind: ScrapedPriceQuote['kind'], value: number, label = 'Stall'): ScrapedPriceQuote => ({
  kind,
  label,
  value,
  text: String(value),
  currency: 'copper',
})

const material = (id: string, name: string, extra: Partial<CraftingItemPrice> = {}): CraftingItemPrice => ({
  id,
  name,
  buyPrice: null,
  sellPrice: null,
  cannotSell: false,
  silverBase: null,
  silverMax: null,
  ...extra,
})

describe('craft material pricing', () => {
  const vendorQuote = (value: number) => ({ value, label: 'Shop', text: String(value) })

  test('narrows duplicate names to the preferred or only priced row', () => {
    const plain = material('miscellaneous-cogwheel', 'Cogwheel')
    const other = material('x', 'Cogwheel', { scrapedQuotes: [scraped('vendor', 5)] })
    expect(narrowCraftMaterialMatches('Cogwheel', [plain, other])).toEqual([plain])
    expect(narrowCraftMaterialMatches('Cogwheel', [other, material('y', 'Cogwheel')])).toEqual([other])
    const pair = [material('a', 'Ore'), material('b', 'Ore')]
    expect(narrowCraftMaterialMatches('Ore', pair)).toEqual(pair)
    expect(narrowCraftMaterialMatches('Cogwheel', pair)).toEqual(pair)
  })

  test('only shares a price when every matching row agrees', () => {
    const at = (value: number | null) => material(`${value}`, 'Ore', { buyPrice: value })
    expect(sharedBuy([]).note).toContain('No catalog item')
    expect(sharedBuy([at(null)]).note).toBe('Buy price unknown')
    expect(sharedBuy([at(null), at(1)]).note).toContain('no stored Buy price')
    expect(sharedBuy([at(1), at(2)]).note).toContain('different Buy prices')
    expect(sharedBuy([at(2), at(2)]).value).toBe(2)

    const vend = (...values: number[]) => material('v', 'Ore', { vendorQuotes: values.map(vendorQuote) })
    expect(sharedVendor([]).note).toContain('No catalog item')
    expect(sharedVendor([vend()]).note).toBe('Vendor price unknown')
    expect(sharedVendor([vend(), vend(1)]).note).toContain('no stored vendor price')
    expect(sharedVendor([vend(2), vend(3)]).note).toContain('different vendor prices')
    expect(sharedVendor([vend(4, 3), vend(3)]).unit).toBe(3)

    const listed = (...values: number[]) => material('l', 'Ore', { scrapedQuotes: values.map((v) => scraped('listed', v)) })
    expect(sharedListedCopper([])).toBeNull()
    expect(sharedListedCopper([material('a', 'Ore', { scrapedQuotes: [scraped('vendor', 1)] })])).toBeNull()
    expect(sharedListedCopper([listed()])).toBeNull()
    expect(sharedListedCopper([listed(), listed(1)])).toBeNull()
    expect(sharedListedCopper([listed(1), listed(2)])).toBeNull()
    expect(sharedListedCopper([listed(0)])).toBeNull()
    expect(sharedListedCopper([listed(8, 9)])).toBe(8)

    const named = (v: number) => material('n', 'Ore', { scrapedQuotes: [scraped('vendor', v)] })
    expect(sharedCopperVendor([named(1), named(2)]).unit).toBeNull()
    expect(sharedCopperVendor([named(1), material('e', 'Ore')]).unit).toBeNull()
    expect(sharedBuyCopper([])).toBeNull()
    expect(sharedBuyCopper([at(null)])).toBeNull()
    expect(sharedBuyCopper([at(100), at(200)])).toBeNull()
    expect(sharedCopperSell([material('s', 'Ore', { scrapedQuotes: [scraped('sell', 1), scraped('sell', 2)] })])).toBeNull()
    expect(sharedCopperSell([material('s', 'Ore', { cannotSell: true })])).toBeNull()
  })
})

describe('craft profit rows', () => {
  const recipe = (itemId: string, ...tokens: Array<string | number>) => ({ itemId, title: 'Crafting Recipes', tokens: ['Materials', ...tokens] })
  const rows = buildCraftProfitRows({
    items: [
      material('sword', 'Sword', { sellPrice: 500 }),
      material('loop', 'Loop', { sellPrice: 5 }),
      material('blade', 'Blade', { cannotSell: true }),
      material('hilt', 'Hilt'),
      material('unsellable', 'Unsellable'),
      material('ingot', 'Ingot', { scrapedQuotes: [scraped('vendor', 40)] }),
      material('ingot2', 'Twin'),
      material('ingot3', 'Twin'),
      material('listed', 'Listed', { scrapedQuotes: [scraped('listed', 7)] }),
      material('bought', 'Bought', { buyPrice: 900 }),
      material('priced', 'Priced', { sellPrice: 90, scrapedQuotes: [scraped('sell', 90)] }),
    ],
    recipes: [
      recipe('sword', '2', 'Ingot', '1', 'Listed', '1', 'Bought'),
      recipe('sword', '50', 'Ingot'),
      recipe('loop', '1', 'Loop', '1', 'Twin'),
      recipe('blade', 'Any', '1', 'Ore', 'Ingot, Nothing'),
      recipe('hilt', 'Any', '1', 'Ore', 'Ingot, Bought'),
      recipe('unsellable', 'Any', '1', 'Ore', 'Nothing, Missing'),
      recipe('ingot2', '1', 'Ingot'),
      recipe('ingot3', '1', 'Ingot'),
      recipe('listed', '1', 'Twin'),
      recipe('priced', '1', 'Nothing'),
      recipe('ghost', '1', 'Ingot'),
    ],
    alternatives: [],
  })
  const byId = (id: string) => rows.find((row) => row.itemId === id)!

  test('chooses the cheapest complete recipe and labels price sources', () => {
    const sword = byId('sword')
    expect(sword.craftCost).not.toBeNull()
    const notes = sword.recipeDetails.flatMap((detail) => detail.materials.map((line) => line.note))
    expect(notes).toEqual(expect.arrayContaining(['th.gl listed purchase price (no vendor rows)', 'Buy price']))
    expect(rows.some((row) => row.itemId === 'ghost')).toBe(false)
  })

  test('explains loops, ambiguity, and unpriced alternatives', () => {
    expect(byId('loop').craftCost).toBeNull()
    const groupNote = (id: string) => byId(id).detail!.groups[0]!.note
    expect(groupNote('blade')).toContain('Priced alternatives: Ingot')
    expect(groupNote('hilt')).toContain('lowest named-vendor unit cost is Ingot')
    expect(groupNote('unsellable')).toContain('needs a named vendor price')
    expect(byId('blade').status).toBe('Incomplete: stored as cannot sell')
    expect(byId('unsellable').status).toBe('Incomplete: Sell price and material price unknown')
    expect(byId('priced').status).toBe('Incomplete: material price unknown')
    expect(byId('hilt').status).toBe('Incomplete: Sell price unknown')
    expect(byId('listed').detail!.materials[0]!.craftable).toBe(true)
  })

  test('sorts complete rows by profit and summarizes gaps', () => {
    const descending = sortCraftProfitRows(rows, 'desc')
    const ascending = sortCraftProfitRows(rows, 'asc')
    expect(descending).toHaveLength(rows.length)
    expect(ascending.at(-1)!.complete).toBe(false)
    const summary = summarizeCraftProfits(rows)
    expect(summary.complete + summary.incomplete).toBe(rows.length)
    expect(summary.cannotSell).toBe(1)
  })
})

describe('crafting recipe views', () => {
  test('reads station, quantities, alternative groups, and labeled extras', () => {
    const view = presentCraftingRecipeView([
      'Intro',
      '',
      'Crafted at',
      'Forge',
      'Materials',
      '2',
      'Iron',
      'Required Blueprint',
      'Plan',
      '',
      'Crafting Station',
      '',
      'Any',
      '1',
      'Wood',
      'Oak, Pine',
      'Any',
    ])
    expect(view.materials).toEqual(['2 × Iron'])
    expect(view.introLines).toContain('Required Blueprint: Plan')
    expect(view.alternativeGroups[0]).toMatchObject({ groupName: 'Wood', optionNames: ['Oak', 'Pine'] })
    expect(presentCraftingRecipeView(['Materials', 'Any']).alternativeGroups[0]!.optionNames).toEqual([])
    expect(presentCraftingRecipeView(['Crafted at']).station).toBeNull()
  })

  test('reads table layouts with station rows', () => {
    const view = presentCraftingTableView(['Name', 'Qty', '', 'Materials', 'Qty', 'Alternatives', 'Iron', 'x2', '—', 'Coal', 'x3', 'Grindstone', '—', '', 'Note'])
    expect(view.materials).toEqual(['2 × Iron', '3 × Coal'])
    expect(view.station).toBe('Grindstone')
    expect(view.introLines).toEqual(expect.arrayContaining(['Name', 'Note']))
    expect(presentCraftingTableView(['x1']).materials).toEqual([])
  })

  test('reads guide layouts with blueprints and location counts', () => {
    const view = presentCraftingGuideView([
      'Required Blueprint',
      'Plan',
      '',
      'Intro',
      'Materials',
      'Iron',
      'x10',
      'Crafting Station',
      'Forge',
      '3 locations',
      '',
      'Tail',
      'Crafting Station',
    ])
    expect(view).toMatchObject({ station: 'Forge', materials: ['10 × Iron'] })
    expect(view.introLines).toEqual(['Required Blueprint: Plan', 'Intro', '3 locations', 'Tail'])
  })
})

describe('acquisition lines', () => {
  const lines = (type: string, extra: Record<string, unknown> = {}) =>
    acquisitionLines({ type, summary: '', ...extra } as unknown as Acquisition)

  test.each([
    ['crafting', 'Crafted.'],
    ['vendor', 'Sold by a vendor.'],
    ['drop', 'Dropped by enemies.'],
    ['quest', 'Quest reward.'],
    ['world_location', 'Found in the world. The exact spot is unconfirmed.'],
    ['world_object', 'Found on a world object. The exact spot is unconfirmed.'],
    ['container', 'Found in a container.'],
    ['dispatch', 'Dispatch reward.'],
    ['npc_trust', 'NPC trust reward.'],
    ['starting_gear', 'Starting gear.'],
    ['salvage', 'Buyback available.'],
  ])('describes a %s source without details', (type, expected) => {
    expect(lines(type)).toEqual([expected])
  })

  test('describes sources with details and summaries', () => {
    expect(lines('world_location', { locations: ['Vale'] })[0]).toContain('Found at Vale.')
    expect(lines('world_location', { summary: 'Near the zone' })).toEqual(['Near the zone.'])
    expect(lines('world_object', { objects: ['Chest'] })[0]).toContain('Found in Chest.')
    expect(lines('world_object', { summary: 'At 12, 40.' })).toEqual(['At 12, 40.'])
    expect(lines('vendor', { vendors: ['12', 'only lowercase'] })).toEqual(['Sold by only lowercase.'])
    expect(lines('unknown', { summary: ' Prose ' })).toEqual(['Prose'])
    expect(lines('unknown')).toEqual([])
    expect(lines('drop', { enemies: [{ enemy: '· 2 places', rate: '' }, { enemy: 'Wolf', rate: '' }] })).toEqual(['Wolf'])
    expect(withUnconfirmedSpot(' ')).toBe('The exact spot is unconfirmed.')
    expect(withUnconfirmedSpot('The exact spot is unconfirmed.')).toBe('The exact spot is unconfirmed.')
  })
})

describe('stat presentation', () => {
  const metrics = new Map<string, MetricDefinition>([
    ['attack', { key: 'attack', label: 'Attack', unit: 'flat', group: 'combat', higherIsBetter: true, itemCount: 1 }],
  ])

  test('infers groups for unknown metrics and honors exclusions', () => {
    const groups = presentCatalogMetrics({
      metrics: { attack: { base: 1, max: 2 }, zzz: { base: 3, max: 3 }, price: { base: 1, max: 1 }, skip: { base: 0, max: 0 } },
      metricsByKey: metrics,
      excludeKeys: new Set(['skip']),
      showGroupHeaders: true,
    })
    expect(groups.flatMap((group) => group.rows.map((row) => row.id)).sort()).toEqual(['attack', 'price', 'zzz'])
    expect(groups.every((group) => group.label)).toBe(true)
  })

  test('keeps non-numeric ranges and drops blank refinement rows', () => {
    expect(buildPresentedValueFromText('Lv 1 -> Lv 2').display).toBe('range')
    expect(buildPresentedValueFromText('High').display).toBe('single')
    expect(buildPresentedValueFromText('5 → 5').display).toBe('single')
    expect(buildPresentedValueFromText('5 → 5.0').display).toBe('single')
    expect(buildPresentedValueFromText('-').baseNumeric).toBeNull()
    const groups = presentRefinementStats([{ label: ' ', value: ' ' }, { label: '', value: '4' }, { label: 'Guard', value: '2', delta: '+1' }])
    expect(groups.flatMap((group) => group.rows)).toHaveLength(2)
    expect(
      presentStatChips([
        { label: 'Buy', value: '1' },
        { label: 'Attack', value: '' },
        { label: 'Attack', value: '1', valueKind: 'price' },
        { label: 'Level', value: 'Lv 2' },
        { label: 'Range', value: 'a → b' },
        { label: 'Name', value: 'words' },
      ]).flatMap((group) => group.rows.map((row) => row.label)),
    ).toEqual(expect.arrayContaining(['Level', 'Range']))
  })

  test('compares only shared metrics across items', () => {
    const board = presentCompareMetricBoard(
      [
        { itemId: 'a', metrics: { attack: { base: 1, max: 2 }, price: { base: 1, max: 1 }, weird: { base: 1, max: 1 }, sockets: { base: 1, max: 1 }, only: { base: 1, max: 1 } } },
        { itemId: 'b', metrics: { attack: { base: 2, max: 2 }, price: { base: 2, max: 2 }, weird: { base: 2, max: 2 }, sockets: { base: 1, max: 1 } } },
      ],
      metrics,
      { a: { attack: { mark: '↓', tone: 'down' } } },
    )
    const rows = board.flatMap((group) => group.rows)
    expect(rows.map((row) => row.id).sort()).toEqual(['attack', 'price', 'weird'])
    expect(rows.find((row) => row.id === 'attack')!.cells[0]!.cue?.tone).toBe('down')
    expect(presentCompareMetricBoard([], metrics)).toEqual([])
  })

  test('formats cues and radar tooltips', () => {
    expect(directionToCue('mixed', '·')).toEqual({ mark: '·', tone: 'mixed' })
    expect(directionToCue('none', 'x')).toBeUndefined()
    expect(directionToCue('up', '')).toBeUndefined()
    expect(buildRadarScaleTooltipCopy([{ label: 'A', max: 1000 }], [], 'Intro', 'No')).toBe('Intro\n\nA: 0–1,000')
    expect(buildRadarScaleTooltipCopy([], [{ label: 'B' }], 'Intro', 'Omitted')).toBe('Intro\n\nOmitted B.')
  })
})

describe('presentation copy', () => {
  test('formats counts, cooldowns, and stored stat keys', () => {
    expect(formatIntegerForDisplay(Number.NaN)).toBe('NaN')
    expect(formatIntegerForDisplay(1234.9)).toBe('1,234')
    expect(formatSkillCooldownStored('0,0,0s')).toBe('0 s')
    expect(formatSkillCooldownStored('5000,5000,5000s')).toBe('5 s')
    expect(formatSkillCooldownStored('1500,1500,1500s')).toBe('1,500 ms')
    expect(formatSkillCooldownStored('1,2,3s')).toBe('1,2,3s')
    expect(formatSkillCooldownStored('1,1,2s')).toBe('1,1,2s')
    expect(formatSkillCooldownStored(`${'9'.repeat(400)},1,1s`)).toBe(`${'9'.repeat(400)},1,1s`)
    expect(humanizeStoredStatLabel('')).toBe('')
    expect(humanizeStoredStatLabel('BoostLevel_ship')).toBe('Boost Level')
  })

  test('splits store names from their requirements', () => {
    expect(peelMerchantStoreRequirement(' ')).toEqual({ shop: '' })
    expect(peelMerchantStoreRequirement('Fishing ShopQuest completion required').requirement).toBe('Quest completion required')
    expect(peelMerchantStoreRequirement('Big Store Knowledge required')).toEqual({ shop: 'Big Store', requirement: 'Knowledge required' })
    expect(peelMerchantStoreRequirement('Camp QuartermasterIron Equipment').shop).toBe('Camp Quartermaster · Iron Equipment')
    expect(peelMerchantStoreRequirement('QuartermasterIron Need to expand camp')).toMatchObject({ requirement: 'Need to expand camp' })
    expect(peelMerchantStoreRequirement('QuartermasterIron').shop).toContain('Quartermaster')
    expect(humanizeMerchantStoreName(' ')).toBe('')
    expect(humanizeMerchantStoreName('ShopQuest')).toBe('Quest shop')
    expect(humanizeMerchantStoreName('ShopHernand')).toBeTruthy()
    expect(humanizeMerchantStoreName('ShopOddThing')).toBe('Shop Odd Thing')
    expect(humanizeMerchantStoreName('QuartermasterIron')).toContain('Quartermaster')
    expect(humanizeMerchantStoreName('saltblackmarket')).toBe('Saltroad Camp Smuggler')
  })
})
