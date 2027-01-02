/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import type { ItemRecord } from '../atoms/itemRecord.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { DetailCard } from '../views/components/DetailCard.tsx'
import { SearchField, type SearchSuggestion } from '../views/components/SearchField.tsx'
import { CatalogFilters } from '../views/containers/CatalogFilters.tsx'
import { RichTooltipDetail } from '../views/containers/RichTooltipDetail.tsx'

let narrow = false

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width') ? narrow : !narrow,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  Element.prototype.scrollIntoView = () => {}
})

afterAll(() => vi.unstubAllGlobals())

afterEach(() => {
  cleanup()
  narrow = false
  vi.useRealTimers()
})

describe('SearchField keyboard behavior', () => {
  const suggestions: SearchSuggestion[] = [
    { id: 'a', label: '@weapons', detail: 'Category', insertText: '@weapons' },
    { id: 'b', label: '@armor', detail: 'Category', insertText: '@armor' },
  ]

  const setup = (extra: Partial<ComponentProps<typeof SearchField>> = {}) => {
    const handlers = {
      onDebouncedChange: vi.fn(),
      onImmediateChange: vi.fn(),
      onPickRecent: vi.fn(),
      onPickSuggestion: vi.fn(),
      onCommit: vi.fn(),
      onRemoveRecent: vi.fn(),
      onClearRecent: vi.fn(),
    }
    render(<SearchField committedValue="" {...handlers} {...extra} />)
    const input = screen.getByPlaceholderText<HTMLInputElement>('Search...')
    const key = (name: string) => fireEvent.keyDown(input, { key: name })
    return { input, key, ...handlers }
  }

  test('wraps through suggestions and accepts one with Enter or Tab', () => {
    const { input, key, onPickSuggestion } = setup({ suggestionsForDraft: () => suggestions })
    fireEvent.focus(input)
    key('ArrowUp')
    key('Enter')
    expect(onPickSuggestion).toHaveBeenLastCalledWith(suggestions[1])
    key('ArrowDown')
    key('Tab')
    expect(onPickSuggestion).toHaveBeenLastCalledWith(suggestions[0])
    fireEvent.click(screen.getByRole('option', { name: /@armor/ }))
    expect(onPickSuggestion).toHaveBeenLastCalledWith(suggestions[1])
    key('a')
    key('Escape')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  test('picks, removes and clears recent searches', () => {
    const { input, key, onPickRecent, onCommit, onRemoveRecent, onClearRecent } = setup({
      recentSearches: ['bow', 'axe'],
    })
    fireEvent.focus(input)
    key('ArrowDown')
    key('Tab')
    expect(onPickRecent).not.toHaveBeenCalled()
    key('Enter')
    expect(onPickRecent).toHaveBeenLastCalledWith('axe')
    expect(onCommit).toHaveBeenLastCalledWith('axe')
    fireEvent.click(screen.getByRole('option', { name: 'bow' }))
    expect(onPickRecent).toHaveBeenLastCalledWith('bow')
    fireEvent.click(screen.getByRole('button', { name: 'Remove recent search: axe' }))
    expect(onRemoveRecent).toHaveBeenCalledWith('axe')
    fireEvent.click(screen.getByRole('button', { name: 'Clear recent searches' }))
    expect(onClearRecent).toHaveBeenCalled()
  })

  test('waits for composition, commits on Enter and blur, and clears', () => {
    vi.useFakeTimers()
    const { input, key, onDebouncedChange, onImmediateChange, onCommit } = setup({ hint: 'Type a name' })
    expect(screen.getByText('Type a name')).toBeTruthy()
    key('Enter')
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: 'か' } })
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(onDebouncedChange).not.toHaveBeenCalledWith('か')
    fireEvent.compositionEnd(input)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(onDebouncedChange).toHaveBeenLastCalledWith('か')
    key('Enter')
    fireEvent.blur(input)
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(onCommit).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(onImmediateChange).toHaveBeenCalledWith('')
    expect(input.value).toBe('')
  })
})

describe('CatalogFilters changes', () => {
  const metrics = [
    { key: 'attack', label: 'Attack', unit: 'flat' as const, group: 'gear' as const, higherIsBetter: true, itemCount: 3 },
  ]

  const setup = (extra: Partial<ComponentProps<typeof CatalogFilters>> = {}) => {
    const store = {
      read: () => ['old search'],
      remember: vi.fn((value: string) => [value]),
      remove: vi.fn(() => []),
      clear: vi.fn(() => []),
    }
    const onChange = vi.fn()
    const onSearchImmediate = vi.fn()
    render(
      <CatalogFilters
        query={{ ...DEFAULT_QUERY, category: 'abyss_gear' }}
        onSearchDebounced={vi.fn()}
        onSearchImmediate={onSearchImmediate}
        searchSyncToken={0}
        categories={['weapons', 'abyss_gear']}
        subcategories={['Sword']}
        allSubcategories={['Sword']}
        rarities={['Rare']}
        tiers={[]}
        characters={['Kliff']}
        categoryImages={{}}
        metrics={metrics}
        facetContext={null}
        categoryMetricCounts={{ abyss_gear: { attack: 3 }, weapons: { attack: 1 } }}
        recentSearchStore={store}
        assetBaseUrl="/"
        onChange={onChange}
        {...extra}
      />,
    )
    const choose = (label: string, pick: number) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }))
      const options = screen.queryAllByRole('option')
      if (!options[pick]) throw new Error(`no option ${pick} for ${label}`)
      const name = options[pick]!.textContent
      fireEvent.click(options[pick]!)
      return name
    }
    return { onChange, onSearchImmediate, store, choose }
  }

  test('emits a patch for each select and toggle', () => {
    const { onChange, choose } = setup()
    choose(CATALOG_COPY.category, 1)
    expect(onChange).toHaveBeenLastCalledWith({ category: 'weapons', subcategory: 'all', usableOn: 'all' })
    choose(CATALOG_COPY.category, 2)
    expect(onChange).toHaveBeenLastCalledWith({ category: 'abyss_gear', subcategory: 'all', usableOn: 'all' })
    choose(CATALOG_COPY.rarity, 1)
    expect(onChange).toHaveBeenLastCalledWith({ rarity: expect.any(String) })
    choose(CATALOG_COPY.metric, 0)
    expect(onChange).toHaveBeenLastCalledWith({ metricKey: expect.any(String) })

    fireEvent.click(screen.getByRole('button', { name: CATALOG_COPY.moreFilters }))
    const selects: Array<[string, string]> = [
      [CATALOG_COPY.subcategory, 'subcategory'],
      [CATALOG_COPY.usableCharacter, 'character'],
      [CATALOG_COPY.dlcFilter, 'dlc'],
      [CATALOG_COPY.questFilter, 'quest'],
      [CATALOG_COPY.acquisitionStatusFilter, 'acquisitionStatus'],
      [CATALOG_COPY.value, 'valueSource'],
      [CATALOG_COPY.direction, 'sortDirection'],
    ]
    for (const [label, key] of selects) {
      choose(label, 1)
      expect(Object.keys(onChange.mock.lastCall![0])).toContain(key)
    }

    choose(CATALOG_COPY.sort, 0)
    expect(onChange.mock.lastCall![0]).toMatchObject({ sortKey: expect.any(String), metricKey: '' })
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${CATALOG_COPY.sort}`) }))
    fireEvent.click(screen.getByRole('option', { name: /Attack/ }))
    expect(onChange).toHaveBeenLastCalledWith({ sortKey: 'attack', metricKey: 'attack' })

    fireEvent.click(screen.getByRole('checkbox', { name: CATALOG_COPY.bestInSlot }))
    expect(onChange).toHaveBeenLastCalledWith({ bestInSlot: true })
  })

  test('toggles grouping and disables metric tools for categories without metrics', () => {
    const grouped = setup({ query: { ...DEFAULT_QUERY, bestInSlot: true, groupBySlot: false, sortKey: 'attack' } })
    fireEvent.click(screen.getByRole('checkbox', { name: CATALOG_COPY.groupBySlot }))
    expect(grouped.onChange).toHaveBeenLastCalledWith({ groupBySlot: true })
    cleanup()
    setup({ metrics: [], categoryMetricCounts: {}, query: { ...DEFAULT_QUERY, sortKey: 'gone' } })
    const best = screen.getByRole<HTMLInputElement>('checkbox', { name: CATALOG_COPY.bestInSlot })
    expect(best.disabled).toBe(true)
    expect(best.closest('label')!.title).toBe(CATALOG_COPY.bestInSlotSuspendedNoMetrics)
  })

  test('remembers, reuses and forgets searches', () => {
    const { onSearchImmediate, store } = setup()
    const input = screen.getByRole('textbox')
    fireEvent.focus(input)
    fireEvent.click(screen.getByRole('option', { name: 'old search' }))
    expect(onSearchImmediate).toHaveBeenLastCalledWith('old search')
    expect(store.remember).toHaveBeenCalledWith('old search')
    fireEvent.click(screen.getByRole('button', { name: `${CATALOG_COPY.removeRecentSearch}: old search` }))
    expect(store.remove).toHaveBeenCalledWith('old search')
    fireEvent.change(input, { target: { value: '@weap' } })
    fireEvent.click(screen.getAllByRole('option')[0]!)
    expect(onSearchImmediate.mock.lastCall![0]).toMatch(/^@\S+/)
  })

  test('clears the recent list', () => {
    const { store } = setup()
    fireEvent.focus(screen.getByRole('textbox'))
    fireEvent.click(screen.getByRole('button', { name: CATALOG_COPY.clearRecentSearches }))
    expect(store.clear).toHaveBeenCalled()
  })

  test('moves filters into a side sheet on narrow screens', () => {
    narrow = true
    const search = 'a very long search phrase that keeps going well past the limit'
    setup({ query: { ...DEFAULT_QUERY, search } })
    expect(screen.getByText(`${search.slice(0, 42)}…`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: CATALOG_COPY.searchAndFilters }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByRole('textbox')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: CATALOG_COPY.closeSidePanel }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('DetailCard sections', () => {
  const sections: ComponentProps<typeof DetailCard>['sections'] = [
    { kind: 'text', title: 'Description', text: 'A blade.' },
    { kind: 'list', title: 'How to Obtain', items: ['1. Talk to Al', 'Bring coin'] },
    {
      kind: 'table',
      title: 'Metrics',
      columns: ['Name', 'Value'],
      rows: [['Attack', { text: '5', tone: 'better', mark: '↑' }], ['Custom', { text: 'x', node: <em>node cell</em> }]],
    },
    { kind: 'node', title: 'Extra', providesOwnHeading: false, node: <span>extra body</span> },
  ]

  test('renders every section kind with its heading', () => {
    render(
      <DetailCard
        title="Blade"
        metaLines={['Rare', { text: 'Weapon', missingImageText: 'No image' }]}
        imageUrl={null}
        imageFallback="B"
        sections={sections}
      />,
    )
    for (const text of ['1. Talk to Al', 'Bring coin', '↑', 'node cell', 'extra body']) {
      expect(screen.getByText(text)).toBeTruthy()
    }
    expect(screen.getByRole('heading', { name: 'Extra' })).toBeTruthy()
  })

  test('splits an embedded page into two columns on wide screens', () => {
    const { container } = render(
      <DetailCard
        title="Blade"
        metaLines={[]}
        imageUrl="/icon.png"
        imageFallback="B"
        surface="embedded"
        detailAccordionResetKey="blade"
        sections={[...sections, { kind: 'text', title: 'Crafting', text: 'Forge it.' }]}
      />,
    )
    expect(container.querySelector('article')!.getAttribute('data-embedded-layout')).toBe('two')
    expect(container.querySelectorAll('[data-embedded-detail-column]')).toHaveLength(2)
  })
})

describe('RichTooltipDetail fallbacks', () => {
  const item = (extra: Partial<ItemRecord> = {}): ItemRecord => ({
    id: 'coin',
    name: 'Test Coin',
    category: 'materials',
    subcategory: null,
    rarity: 'Rare',
    tier: null,
    icon: null,
    usableBy: [],
    usableOn: [],
    flags: { isDlc: false, isQuestReward: false },
    summary: '',
    description: '',
    descriptions: [],
    abyssGear: null,
    refinement: [],
    acquisition: [],
    sourceLabel: null,
    variantOf: null,
    walkthroughs: [],
    mapPoints: [],
    vendorLines: [],
    questLines: [],
    craftingAlternatives: [],
    refinementAlternatives: [],
    petMountAcquisition: null,
    effects: [],
    metrics: {},
    sections: [],
    obtainMethods: [],
    buyPrice: null,
    sellPrice: null,
    cannotSell: false,
    ...extra,
  }) as unknown as ItemRecord

  const context = {
    assetBaseUrl: '/',
    scrapedVendorQuotes: [],
    sellerReadableShops: new Map(),
    vendorShopAliases: new Map(),
  } as unknown as Pick<ComponentProps<typeof RichTooltipDetail>, 'assetBaseUrl' | 'scrapedVendorQuotes'>

  const show = (extra: Partial<ComponentProps<typeof RichTooltipDetail>>) =>
    render(
      <RichTooltipDetail presentation="rich" item={null} categoryImageUrl={null} {...context} {...extra} />,
    )

  test('explains an unknown material', () => {
    show({})
    expect(screen.getByText(CATALOG_COPY.materialAcquisitionUnknown)).toBeTruthy()
  })

  test('titles currency tooltips from the coin or the item', () => {
    show({ presentation: 'currency', currencyUnit: 'silver', priceCopper: 250 })
    expect(screen.getByRole('heading', { name: CATALOG_COPY.silverCoin })).toBeTruthy()
    expect(screen.getByText(CATALOG_COPY.currencyRawCopper)).toBeTruthy()
    cleanup()
    show({ presentation: 'currency', currencyUnit: 'copper' })
    expect(screen.getByRole('heading', { name: CATALOG_COPY.copperCoin })).toBeTruthy()
    cleanup()
    show({ presentation: 'currency', currencyUnit: 'copper', item: item({ icon: 'coin.png' }), categoryImageUrl: '/c.png' })
    expect(screen.getByRole('heading', { name: 'Test Coin' })).toBeTruthy()
  })

  test('lists usage restrictions and source flags', () => {
    show({
      item: item({ usableBy: ['Kliff', 'Oongka'], flags: { isDlc: true, isQuestReward: true } }),
    })
    const meta = screen.getByText(new RegExp(`${CATALOG_COPY.usableBy} Kliff, Oongka`))
    expect(meta.textContent).toContain(CATALOG_COPY.dlc)
    expect(meta.textContent).toContain(CATALOG_COPY.questReward)
  })
})
