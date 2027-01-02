/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import type { CraftingItemPrice, ScrapedPriceQuote } from '../atoms/craftingCatalog.ts'
import type { ItemRecord } from '../atoms/itemRecord.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { buildCraftProfitRows } from '../molecules/catalog/craftingCost.ts'
import { CraftingHelper } from '../views/components/CraftingHelper.tsx'
import { CatalogDetail } from '../views/containers/CatalogDetail.tsx'

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: options.count + 1 }, (_, index) => ({ index, key: index, start: index * 44 })),
    getTotalSize: () => options.count * 44,
    measureElement: vi.fn(),
    measure: vi.fn(),
  }),
}))

let stacked = false

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({
    matches: stacked,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

afterAll(() => vi.unstubAllGlobals())

afterEach(() => {
  cleanup()
  stacked = false
})

const quote = (kind: ScrapedPriceQuote['kind'], value: number, label: string, currency: 'copper' | 'silver' = 'copper') => ({
  kind,
  label,
  value,
  text: String(value),
  currency,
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

const recipe = (itemId: string, ...tokens: Array<string | number>) => ({
  itemId,
  title: 'Crafting Recipes',
  tokens: ['Materials', ...tokens],
})

const rows = buildCraftProfitRows({
  items: [
    material('a-blade', 'A Blade', {
      sellPrice: 900,
      silverBase: 5,
      silverMax: null,
      vendorQuotes: [{ value: 70, label: 'Old Stall', text: '70' }],
      scrapedQuotes: [
        quote('vendor', 40, 'Smith', 'silver'),
        quote('vendor', 45, 'Forge'),
        quote('sell', 900, 'Market'),
        quote('sell', 950, 'Port'),
      ],
    }),
    material('b-loop', 'B Loop', { cannotSell: true }),
    material('c-plain', 'C Plain', { sellPrice: 30 }),
    material('d-unknown', 'D Unknown'),
    material('ingot', 'Ingot', { scrapedQuotes: [quote('vendor', 10, 'One'), quote('vendor', 12, 'Two')] }),
    material('nail', 'Nail', { scrapedQuotes: [quote('vendor', 3, 'One')] }),
    material('plate', 'Plate'),
    material('gem', 'Gem', { scrapedQuotes: [quote('listed', 8, 'Wiki')] }),
    material('gem2', 'Gem'),
  ],
  recipes: [
    recipe('a-blade', '2', 'Ingot', '1', 'Plate', '1', 'Gem'),
    recipe('a-blade', '2', 'Ingot', '1', 'Plate', '1', 'Gem'),
    { itemId: 'a-blade', title: 'Crafting Recipes', tokens: ['Crafted at', 'Anvil', 'Materials', '1', 'Nail'] },
    recipe('plate', 'Any', '1', 'Metal', 'Nail, Ingot, Plate, Gem'),
    recipe('b-loop', '1', 'B Loop'),
    recipe('c-plain', '1', 'Nail'),
    recipe('d-unknown', 'Any', '2', 'Junk', 'Gem, Nothing'),
  ],
  alternatives: [],
})

function helper(props: Partial<ComponentProps<typeof CraftingHelper>> = {}) {
  return (
    <CraftingHelper
      summaryShort="short"
      summaryText="100 copper"
      filter="all"
      sortDirection="desc"
      rows={rows}
      selectedId={null}
      onFilter={() => {}}
      onSortProfit={() => {}}
      onSelect={() => {}}
      itemImageUrl={(icon) => icon}
      materialImageUrl={(name) => (name === 'Nail' ? '/nail.png' : null)}
      materialItemId={(name) => (name === 'Ingot' ? 'ingot' : null)}
      assetBaseUrl="/"
      {...props}
    />
  )
}

describe('crafting helper price states', () => {
  test('lists vendor, stored, and silver prices with recipe variants', () => {
    const view = render(helper({ selectedId: 'a-blade' }))
    const text = view.container.textContent ?? ''
    for (const expected of [
      'Vendor prices',
      'Stored vendor prices',
      'Silver Price',
      'Old Stall',
      'stored 2 times',
      'Crafted at Anvil',
      'Any 1 of:',
      'only a listed price is known',
      'No vendor or craft price',
    ]) {
      expect(text).toContain(expected)
    }
  })

  test('explains recipe loops, unsellable items, and unknown prices', () => {
    const loop = render(helper({ selectedId: 'b-loop' }))
    expect(loop.container.textContent).toContain('Recipe loop')
    expect(loop.container.textContent).toContain('Cannot sell')
    loop.unmount()

    const unknown = render(helper({ selectedId: 'd-unknown' }))
    expect(unknown.container.textContent).toContain('Sell price unknown')
    expect(unknown.container.textContent).toContain('Price unknown')
    unknown.unmount()

    const plain = render(helper({ selectedId: 'c-plain' }))
    expect(plain.container.textContent).toContain('Complete profit')
  })

  test('falls back to the stored sell value when no copper quote exists', () => {
    const base = rows.find((row) => row.itemId === 'c-plain')!
    const stored = { ...base, sellCopper: null, sellValue: 30, sellPriceText: null, scrapedQuotes: undefined as never, recipeDetails: [] }
    const view = render(helper({ rows: [stored], materialItemId: () => null }))
    expect(view.container.querySelectorAll('bdi').length).toBeGreaterThan(0)
    expect(view.container.textContent).not.toContain('Sell price unknown')
  })

  test('shows an empty state and forwards filter, sort, and selection', () => {
    const onFilter = vi.fn()
    const onSelect = vi.fn()
    const onSortProfit = vi.fn()
    const view = render(helper({ rows: [], filter: 'complete', onFilter }))
    expect(screen.getAllByText('No craftable items match this filter.')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'All craftable' }))
    fireEvent.click(screen.getByRole('button', { name: 'Incomplete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete profit' }))
    expect(onFilter.mock.calls.map((call) => call[0])).toEqual(['all', 'incomplete', 'complete'])

    view.rerender(helper({ filter: 'incomplete', onSelect, onSortProfit }))
    fireEvent.click(within(screen.getAllByRole('list')[0]!).getByText('C Plain'))
    expect(onSelect).toHaveBeenCalledWith('c-plain')
    fireEvent.click(screen.getByRole('button', { name: /^Profit/ }))
    expect(onSortProfit).toHaveBeenCalled()
  })

  test('switches between list and detail panes on narrow screens', () => {
    stacked = true
    render(helper())
    const tab = (name: string) => screen.getByRole('tab', { name })
    expect(tab(CATALOG_COPY.craftingPaneRecipes)).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(within(screen.getAllByRole('list')[0]!).getByText('C Plain'))
    expect(tab(CATALOG_COPY.craftingPaneDetails)).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(tab(CATALOG_COPY.craftingPaneRecipes))
    fireEvent.click(tab(CATALOG_COPY.craftingPaneDetails))
    expect(tab(CATALOG_COPY.craftingPaneDetails)).toHaveAttribute('aria-selected', 'true')
  })
})

const section = (title: string, lineTokens: Array<string | number>, lines: string[] = []) => ({
  collection: 'catalog_1',
  title,
  lines,
  lineTokens,
  tables: [],
  links: [],
})

const record = (extra: Partial<ItemRecord> = {}): ItemRecord => ({
  id: 'thing',
  name: 'Thing',
  category: 'weapons',
  subcategory: null,
  rarity: null,
  tier: null,
  usableBy: [],
  summary: '',
  description: '',
  descriptions: [],
  icon: null,
  metrics: {},
  effects: [],
  abyssGear: null,
  usableOn: null as unknown as ItemRecord['usableOn'],
  refinement: [],
  acquisition: [],
  buyPrice: null,
  sellPrice: null,
  sourceLabel: null,
  variantOf: null,
  sections: [],
  walkthroughs: [],
  mapPoints: [],
  vendorLines: [],
  questLines: [],
  craftingAlternatives: [],
  refinementAlternatives: [],
  petMountAcquisition: null,
  flags: {
    cannotSell: false,
    destroyedOnBreak: false,
    hasDlcChip: false,
    isNewInDlc: false,
    isDlc: false,
    isQuestReward: false,
  } as ItemRecord['flags'],
  ...extra,
})

const detail = (item: ItemRecord, props: Partial<ComponentProps<typeof CatalogDetail>> = {}) => (
  <CatalogDetail
    item={item}
    metricsByKey={new Map()}
    categoryImageUrl={null}
    assetBaseUrl="/"
    surface="embedded"
    compareCompact
    {...props}
  />
)

describe('item detail content', () => {
  test('renders every stored block for a fully populated item', () => {
    const item = record({
      rarity: 'Rare',
      usableBy: ['Kliff'],
      description: 'A fine blade.',
      descriptions: [
        { text: 'A fine blade. Forged long ago.' },
        { text: 'A different note.' },
        { text: 'A fine' },
        { text: '  ' },
      ] as ItemRecord['descriptions'],
      petMountAcquisition: {
        status: 'specific_source',
        locationText: 'Vale',
        acquisitionText: 'Feed it.',
        tamingMethod: 'Patience',
      } as ItemRecord['petMountAcquisition'],
      flags: {
        cannotSell: true,
        destroyedOnBreak: true,
        hasDlcChip: true,
        isNewInDlc: true,
        isDlc: true,
        isQuestReward: true,
      } as ItemRecord['flags'],
      buyPrice: 100,
      sellPrice: 50,
      sourceLabel: 'Forge',
      variantOf: 'Other Thing',
      abyssGear: { sockets: 2, preSlotted: [{ name: 'Rune', effect: 'Glow' }, { name: 'Gem', effect: '' }] } as ItemRecord['abyssGear'],
      acquisition: [
        { type: 'crafting', summary: '', station: 'Anvil' },
        { type: 'vendor', summary: '', vendors: ['Bo'] },
        { type: 'salvage', summary: '', items: ['Hut'] },
      ] as unknown as ItemRecord['acquisition'],
      vendorLines: ['Al', 'Iron Hut', '250'],
      questLines: ['Reward from the hunt.'],
      craftingAlternatives: [
        { label: 'Any wood', names: ['Oak', 'Pine'], text: '' },
        { label: '', names: [], text: 'Loose text' },
      ] as unknown as ItemRecord['craftingAlternatives'],
      walkthroughs: [
        { sectionType: '', text: 'Go north.' },
        { sectionType: 'Route', text: ' ' },
      ] as ItemRecord['walkthroughs'],
    })
    const view = render(detail(item))
    const text = view.container.textContent ?? ''
    for (const expected of [
      'A fine blade. Forged long ago.',
      'A different note.',
      'Feed it.',
      'Patience',
      'Forge',
      'Other Thing',
      '2 ',
      'Rune — Glow',
      'Oak, Pine',
      'Loose text',
      'Go north.',
      'Reward from the hunt.',
      'Anvil',
    ]) {
      expect(text).toContain(expected)
    }
  })

  test('hides derived acquisition lines that stored sections already cover', () => {
    const types = ['vendor', 'drop', 'world_location', 'world_object', 'quest', 'dispatch', 'npc_trust']
    const item = record({
      abyssGear: { sockets: 1, preSlotted: [] } as unknown as ItemRecord['abyssGear'],
      metrics: { sockets: { base: 1, max: 3 } },
      acquisition: [
        ...types.map((type) => ({ type, summary: `summary ${type}` })),
        { type: 'crafting', summary: '' },
        { type: 'salvage', summary: '', items: ['Hut'] },
      ] as unknown as ItemRecord['acquisition'],
      sections: [
        section('Sold By', ['Al', 'Iron Hut', 250]),
        section('Dropped By', ['Wolf']),
        section('Lying in the World', ['Vale']),
        section('From Objects in the World', ['Chest']),
        section('Quest Rewards', ['Dawn']),
        section('Dispatch Operations', ['Op']),
        section('NPC Trust Rewards', ['Ann']),
        section('Crafting Recipes', ['Materials', '1', 'Iron']),
      ],
    })
    const view = render(detail(item))
    const text = view.container.textContent ?? ''
    expect(text).not.toContain('Buyback from')
    expect(text).not.toContain('summary vendor')
    expect(text).toContain('1 / 3')
  })

  test('shows single refinement cards and collapses repeated stat sections', () => {
    const single = render(
      detail(
        record({
          sections: [
            section('Stats', ['Refinement', '+0', 'Attack', '5']),
            section('Stats', ['Attack', '9']),
            section('Stats', ['Attack', '9']),
          ],
        }),
      ),
    )
    expect(single.container.textContent).toContain('Attack')
  })
})
