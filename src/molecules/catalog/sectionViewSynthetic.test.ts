import { describe, expect, test } from 'vitest'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import { polishSectionPresentation } from './sectionPresentationPolish.ts'
import type { SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'
import { presentSection, presentTokenList } from './sectionView.ts'
import { presentCraftingSection } from './sectionViewRecoverable.ts'

function section(title: string, lineTokens: Array<string | number>, extra: Partial<RestoredSection> = {}): RestoredSection {
  return {
    collection: 'c',
    title,
    lines: lineTokens.map(String),
    lineTokens,
    tables: [],
    links: [],
    ...extra,
  }
}

const lines = (view: SectionPresentation) => view.storedLines
const chips = (view: SectionPresentation) => view.chips.map((chip) => `${chip.label}=${chip.value}`)
const vendors = (view: SectionPresentation) => view.entries.flatMap((entry) => (entry.kind === 'vendor' ? [entry] : []))

describe('presentTokenList sentence reconstruction', () => {
  test('glues punctuation, connectors, and unfinished sentences back together', () => {
    const view = presentTokenList([
      'found near the',
      'Old Mill',
      ',',
      'Crimson Hills',
      'and',
      'beyond',
      '.',
      'A very long sentence that ends properly here.',
      '.',
      'Bring',
      'Iron',
      '.',
    ])
    expect(lines(view)[0]).toBe('found near the Old Mill , Crimson Hills and beyond .')
    expect(lines(view).join(' ')).toContain('properly here. .')
    expect(lines(view).at(-1)).toContain('Bring Iron .')
  })

  test('pairs labels with values, bonuses, quantities, and drop chances', () => {
    const view = presentTokenList(
      [
        'Crafted at',
        'Greymane Cook',
        'Cooldown',
        '30s',
        'Required Quest',
        'Required Blueprint',
        'Wolf Fang',
        'x2',
        'Power',
        '+5',
        'Lonely Name',
        '77',
      ],
      'Notes',
    )
    expect(lines(view)).toEqual(expect.arrayContaining(['Cooldown: 30s', 'Required Blueprint: Wolf Fang']))
    expect(lines(view)[0]).toMatch(/^Crafted at: /)
    expect(chips(view)).toEqual(expect.arrayContaining(['Power=+5', '77=', 'Required Quest=']))

    const pet = presentTokenList(['Leather', 'Helm'], 'Pet Gear')
    expect(chips(pet)).toEqual(['Leather=Helm'])
    const drop = presentTokenList(['Wolf', '5% chance', '· 2 places', 'Bear', 'x3 Hide'], 'Dropped By')
    expect(lines(drop)[0]).toBe('Wolf: 5% chance · 2 places')
    const start = presentTokenList(['Kliff', 'Wears it from the start'], 'Starting Equipment')
    expect(chips(start)).toEqual(['Kliff=Wears it from the start'])
    const recipe = presentTokenList(['2×', 'Iron Ore', 'Ore', '×3'], 'Crafting Recipes')
    expect(chips(recipe)).toEqual(['Iron Ore=2×', 'Ore=×3'])
    const stats = presentTokenList(['Attack'], 'Item Stats')
    expect(chips(stats)).toEqual(['Attack='])
  })

  test('splits comma lists and stored separators only where meaningful', () => {
    expect(chips(presentTokenList(['Iron, Copper, Tin'], 'Notes')).length + lines(presentTokenList(['Iron, Copper, Tin'], 'Notes')).length).toBe(3)
    expect(lines(presentTokenList(['Iron, Copper'], 'Crafting'))).toEqual(['Iron', 'Copper'])
    expect(lines(presentTokenList(['Iron, Copper'], 'How to Obtain'))).toEqual(['Iron', 'Copper'])
    expect(lines(presentTokenList(['Iron, Copper'], 'Notes'))).toEqual(['Iron, Copper'])
    for (const kept of ['1,000', 'a,', 'The, End', 'Vol. 1, Two', '12, 13']) {
      expect(presentTokenList([kept], 'Crafting').entries.length).toBe(1)
    }
    expect(presentTokenList(['Bo · 5', 'plain', ' · x'], 'Sold By').entries.length).toBeGreaterThan(0)
    expect(presentTokenList([' ', 'x · y'], 'Vendors').entries.length).toBeGreaterThan(0)
  })

  test('attaches bare vendor prices to the preceding unpriced chip', () => {
    const view = presentTokenList(['gluedShopName42', '120', 'otherGluedName7', '1.5'], 'Recoverable Items')
    expect(view.chips).toHaveLength(2)
    expect(view.chips.every((chip) => chip.value.length > 0 && chip.valueKind === 'price')).toBe(true)
    const named = presentTokenList(['Kliff', 'Wears it from the start', '12'], 'Vendors')
    expect(named.entries.length).toBeGreaterThan(0)
  })
})

describe('presentSection dispatch by title', () => {
  test('keeps table cells and links that the tokens did not already cover', () => {
    const view = presentSection(
      section('Notes', ['Alpha'], {
        tables: [{ headers: ['Head', ' '], rows: [{ rowClass: null, cells: [7, ' ', 'Alpha'] }] }],
        links: ['Extra link', ' ', 'Solo'],
      }),
    )
    expect(lines(view)).toEqual(['Alpha', 'Head', '7', 'Extra link', 'Solo'])
    expect(view.unsplittable).toEqual(expect.arrayContaining(['Head', 'Solo']))
  })

  test('lists only links for tabled obtain sections', () => {
    const view = presentSection(
      section('Additional Info', ['Alpha'], {
        tables: [{ headers: ['Hidden'], rows: [] }],
        links: ['Shown link', ''],
      }),
    )
    expect(lines(view)).toEqual(['Alpha', 'Shown link'])
  })

  test('filters echoed and mashed sold-by lines', () => {
    const view = presentSection(
      section('Sold By', ['Leore', 'Delesyia Equipment Shop', '100'], {
        lines: ['', 'Leore', 'LeoreDelesyia Equipment Shop100', 'Street VendorSouthern Street Vendor', 'Keep me'],
      }),
      { knownSellCopper: 1 },
    )
    expect(vendors(view)[0]).toMatchObject({ seller: 'Leore' })
    const untokened = presentSection(section('Vendors', [], { lines: ['Leore Delesyia Equipment Shop 100', ' '] }))
    expect(untokened.entries.length).toBeGreaterThan(0)
  })

  test('presents stats, sockets, locations, and mount blocks', () => {
    const stats = presentSection(section('Stats', ['Attack', '12']))
    expect(stats.entries.length).toBeGreaterThan(0)
    const raw = presentSection(section('Socket Stats', ['???']))
    expect(raw.entries.every((entry) => entry.kind === 'line')).toBe(true)
    const sockets = presentSection(section('Sockets (2)', ['Gem', 'Attack', '+5', 'Gem (rare)', 'Ruby', 'Gem Lv 2']))
    expect(lines(sockets)[0]).toContain('Gem — Attack +5')
    expect(lines(presentSection(section('Locations', ['Hill', 'Show 0 more', 'Dale'])))).toEqual(['Hill', 'Dale'])
    expect(lines(presentSection(section('Location', ['Hill'])))).toEqual(['Hill'])
    expect(lines(presentSection(section('Map Points', ['Dale'])))).toEqual(['Dale'])
    const mount = presentSection(section('', ['Health', '100', 'Stamina', '50']))
    expect(mount.chips.length).toBeGreaterThan(0)
    const collectionTitled = presentSection(section('c', ['Health', '100', 'Stamina', '50']))
    expect(collectionTitled.chips).toEqual(mount.chips)
    expect(presentSection(section('Item Stats', ['Attack', '5'])).entries.length).toBeGreaterThan(0)
  })

  test('renders store tables and quest tables for How to Obtain', () => {
    const view = presentSection(
      section('How to Obtain', ['Buy from Merchant', 'Store', 'Location', 'Stock', 'Price', 'x'], {
        tables: [
          {
            headers: ['Store', 'Location', 'Stock', 'Price'],
            rows: [
              { rowClass: null, cells: ['Shop A', 'Town', 2, 150] },
              { rowClass: null, cells: ['Shop B', '', '', 1.5] },
              { rowClass: null, cells: ['', 'Dale', '1', 'Ask'] },
              { rowClass: null, cells: ['Shop C'] },
            ],
          },
          {
            headers: ['Quest', 'Type', 'Qty'],
            rows: [
              { rowClass: null, cells: ['Rescue', 'Main', 1] },
              { rowClass: null, cells: ['', '', ''] },
            ],
          },
        ],
      }),
    )
    expect(chips(view)).toEqual(
      expect.arrayContaining(['Store=Shop A', 'Stock=2', 'Quest=Rescue', 'Type=Main', 'Qty=1', 'Price=Ask']),
    )
    expect(lines(view)).toContain('Buy from Merchant')
  })

  test('falls back through rebuy and plain layouts without tables', () => {
    const rebuy = ['Store', 'Location', 'Stock', 'Price']
    const full = presentSection(
      section('Rebuy from Merchant', ['This merchant only restocks after the long rains.', 'Tag', ...rebuy, 'Shop A', 'Restocks', 'daily', 'Town', '3', 'Ask']),
    )
    expect(chips(full)).toEqual(expect.arrayContaining(['Store=Shop A', 'Location=Town', 'Price=Ask', 'Tag=']))
    expect(lines(full)).toEqual(expect.arrayContaining(['This merchant only restocks after the long rains.', 'Restocks daily']))
    const short = presentSection(section('Rebuy from Merchant', [...rebuy, 'Shop A']))
    expect(short.entries.length).toBeGreaterThan(0)
    const headerless = presentSection(section('Rebuy from Merchant', ['Store', 'x']))
    expect(headerless.entries.length).toBeGreaterThan(0)

    const embedded = presentSection(section('How to Obtain', ['Intro', ...rebuy, 'Shop A', 'Town', '3', '200']))
    expect(chips(embedded)).toEqual(expect.arrayContaining(['Store=Shop A', 'Stock=3']))
    const leading = presentSection(section('How to Obtain', [...rebuy, 'Shop A', 'Town', '3', '200']))
    expect(chips(leading)).toContain('Store=Shop A')
    expect(lines(presentSection(section('How to Obtain', ['Dig it up'])))).toEqual(['Dig it up'])
    const questOnly = presentSection(
      section('How to Obtain', ['Quest', 'x'], {
        tables: [{ headers: ['Quest', 'Qty'], rows: [{ rowClass: null, cells: ['Q', 2] }] }],
      }),
    )
    expect(chips(questOnly)).toContain('Quest=Q')
  })

  test('presents recoverable listings with sell and buyback prices', () => {
    const recoverable = { silverPriceBase: null, vendorQuotes: [], knownSellCopper: 12 }
    const priced = presentSection(
      section('Recoverable Items', ['Lost goods can be bought back from these sellers today.', 12, 'Leore', 'Big Shop', 500, 'Bo', 'Small Shop', '7'], {
        links: ['LeoreDelesyia Equipment Shop574'],
      }),
      { recoverable },
    )
    expect(vendors(priced)[0]!.prices![0]).toEqual({ label: 'Sell price', copper: 12 })
    expect(vendors(priced)).toHaveLength(2)

    const bare = presentSection(section('Recoverable Items', ['Leore', 'Big Shop', '500']))
    expect(vendors(bare)[0]!.prices).toEqual([expect.objectContaining({ label: 'Buyback price' })])

    const unpriced = presentSection(
      section('Recoverable Items', ['Leore', 'Big Merchant', 'note'], {
        links: ['BoDemeniss Equipment Shop574', 'not a link'],
      }),
    )
    expect(vendors(unpriced).map((entry) => entry.seller)).toEqual(expect.arrayContaining(['Leore', 'Bo']))
    const linked = presentSection(
      section('Recoverable Items', ['12'], { links: ['BoDemeniss Equipment Shop574'] }),
      { recoverable },
    )
    expect(vendors(linked)).toHaveLength(1)
    expect(linked.entries.length).toBeGreaterThan(1)
    const noTokens = presentSection(section('Recoverable Items', [], { lines: ['Just prose'] }))
    expect(lines(noTokens)).toEqual(['Just prose'])
  })

  test('chooses the crafting layout from the tokens present', () => {
    const table = presentCraftingSection(['Qty', 'Materials', 'Alternatives', '2', 'Iron', 'Copper'], 'Crafting')
    const recipe = presentCraftingSection(['Any', 'Iron', 'x2', 'Materials', 'Wood', 'x1', 'Materials', 'dup'], 'Crafting Recipes')
    const guide = presentCraftingSection(['Gather the ore and smelt it.'], 'Crafting')
    const trimmed = presentCraftingSection(
      ['Crafted at', 'Forge', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'Recipe', 'dropped'],
      'Crafting Recipe',
    )
    for (const view of [table, recipe, guide, trimmed]) expect(view.entries.length).toBeGreaterThan(0)
    expect(JSON.stringify(recipe)).not.toContain('dup')
    expect(JSON.stringify(trimmed)).not.toContain('dropped')
  })
})

describe('polishSectionPresentation', () => {
  const vendor = (extra: Partial<Extract<SectionEntry, { kind: 'vendor' }>>): SectionEntry => ({
    kind: 'vendor',
    seller: '',
    shop: 'Stall',
    ...extra,
  })
  const polish = (entries: SectionEntry[]) =>
    polishSectionPresentation({ chips: [], storedLines: [], unsplittable: [], entries }).entries

  test('formats cooldowns and splits store requirements into their own chip', () => {
    const out = polishSectionPresentation({
      chips: [{ label: 'Cooldown', value: '90', stored: '90' }],
      storedLines: ['Cooldown: 90', 'Cooldown: 90'],
      unsplittable: [],
      entries: [
        { kind: 'chip', chip: { label: 'Store', value: 'Big ShopQuest completion required', stored: 'x' } },
        { kind: 'craftRecipe', ingredients: [{ name: 'Ore', quantity: '2', alternatives: ['Tin'] }] },
        { kind: 'compactRow', segments: ['a'] },
      ],
    })
    expect(out.storedLines).toHaveLength(1)
    expect(out.entries.map((entry) => entry.kind)).toEqual(['chip', 'chip', 'craftRecipe', 'compactRow'])
  })

  test('drops empty pet costume rows shadowed by priced pet shops', () => {
    const priced = vendor({ seller: 'Bo', shop: 'Pet Shop', prices: [{ label: 'Buy', copper: 5 }] })
    const out = polish([
      vendor({ seller: 'Bo', shop: 'Pet Costume' }),
      vendor({ seller: 'Al', shop: 'Pet Costume' }),
      vendor({ seller: 'Cy', shop: '' }),
      priced,
    ])
    expect(out.map((entry) => (entry.kind === 'vendor' ? entry.seller : ''))).toEqual(['Al', 'Cy', 'Bo'])
  })

  test('removes mashed lines already represented by vendor rows', () => {
    const line = (text: string): SectionEntry => ({ kind: 'line', text })
    const out = polish([
      vendor({ seller: 'Leore', shop: 'Delesyia Equipment Shop', prices: [{ label: 'Buy', copper: 150 }] }),
      vendor({ seller: 'Nia', shop: 'Hernand Barber Shop', priceCopper: 7, requirement: 'After the raid' }),
      line('LeoreDelesyia Equipment Shop1.5'),
      line('LeoreDelesyia Equipment Shop999'),
      line('NiaHernand Barber Shop7'),
      line('ZedNowhere Shop After dusk 3'),
      line('plain words'),
    ])
    expect(out.flatMap((entry) => (entry.kind === 'line' ? [entry.text] : []))).toEqual(['plain words'])
    expect(out.filter((entry) => entry.kind === 'vendor')).toHaveLength(2)
  })
})
