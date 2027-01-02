import { describe, expect, test } from 'vitest'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import { presentSection } from './sectionView.ts'
import type { SectionEntry, SectionPresentContext } from './sectionPresentationTypes.ts'

const section = (
  title: string,
  lineTokens: Array<string | number>,
  extra: Partial<RestoredSection> = {},
): RestoredSection => ({
  collection: 'items',
  title,
  lines: [],
  lineTokens,
  tables: [],
  links: [],
  ...extra,
})

const chips = (entries: SectionEntry[]) =>
  entries.flatMap((entry) => (entry.kind === 'chip' ? [`${entry.chip.label}=${entry.chip.value}`] : []))
const lineTexts = (entries: SectionEntry[]) =>
  entries.flatMap((entry) => (entry.kind === 'line' ? [entry.text] : []))
const vendors = (entries: SectionEntry[]) =>
  entries.flatMap((entry) => (entry.kind === 'vendor' ? [entry] : []))

describe('Recoverable Items sections', () => {
  const context: SectionPresentContext = {
    recoverable: { silverPriceBase: null, vendorQuotes: [], knownSellCopper: 250 },
  }

  test('turns seller, shop, price triples into vendor rows and attaches the sell price once', () => {
    const view = presentSection(
      section('Recoverable Items', [250, 'Al', 'Dem Equipment Shop', '900', 'Bo', 'Her Equipment Shop', '800']),
      context,
    )
    const rows = vendors(view.entries)
    expect(rows.map((row) => row.seller)).toEqual(expect.arrayContaining(['Al', 'Bo']))
    const sellRows = rows.flatMap((row) => row.prices ?? []).filter((price) => price.label === 'Sell price')
    expect(sellRows).toEqual([{ label: 'Sell price', copper: 250 }])
  })

  test('uses the stored price as the buyback price without item context', () => {
    const view = presentSection(section('Recoverable Items', ['Al', 'Big Shop', '900']))
    expect(vendors(view.entries)[0]!.prices).toEqual([{ label: 'Buyback price', copper: 900 }])
  })

  test('keeps unpriced pairs and reads mashed links', () => {
    const view = presentSection(
      section('Recoverable Items', ['Cy', 'Odd Merchant', 'leftover'], {
        links: ['DevaGeneral Shop 120', 'Not a link', "Ann Tailor's Shop 5.5"],
      }),
      context,
    )
    expect(vendors(view.entries).map((row) => row.seller)).toEqual(expect.arrayContaining(['Cy', 'Deva General', 'Ann']))
    expect(lineTexts(view.entries)).toContain('leftover')
  })

  test('shows a standalone sell price when no vendor row consumed it', () => {
    const view = presentSection(section('Recoverable Items', [250]), context)
    expect(JSON.stringify(view.entries)).toContain('250')
  })
})

describe('Crafting sections', () => {
  test('drops duplicated material blocks before presenting', () => {
    const view = presentSection(
      section('Crafting Recipes', ['Crafted at', 'Forge', 'Materials', '2', 'Iron', 'Materials', '3', 'Coal']),
    )
    expect(JSON.stringify(view.entries)).toContain('Iron')
    expect(JSON.stringify(view.entries)).not.toContain('Coal')
  })

  test('cuts trailing repeats after an alternative group', () => {
    const view = presentSection(
      section('Crafting Recipe', ['Materials', 'Any', '1', 'Wood', 'Oak, Pine', 'Crafting Station', 'Bench']),
    )
    expect(JSON.stringify(view.entries)).not.toContain('Bench')
    expect(JSON.stringify(view.entries)).toContain('Oak')
  })

  test('reads table and guide layouts', () => {
    const table = presentSection(section('Crafting Recipes', ['Materials', 'Qty', 'Alternatives', 'Iron', 'x2', '—']))
    expect(JSON.stringify(table.entries)).toContain('Iron')
    const guide = presentSection(section('Crafting', ['Intro', 'Materials', 'Iron', 'x10', 'Crafting Station', 'Forge']))
    expect(lineTexts(guide.entries).join(' ')).toContain('Crafted at')
  })
})

describe('How to Obtain and rebuy sections', () => {
  const table = (headers: string[], ...rows: Array<Array<string | number>>) => ({
    headers,
    rows: rows.map((cells) => ({ cells })),
  })

  test('turns vendor tables into store, location, stock, and price chips', () => {
    const view = presentSection(
      section('How to Obtain', ['Buy from Merchant', 'Store', 'Location', 'Stock', 'Price', 'x'], {
        tables: [
          table(
            ['Store', 'Location', 'Stock', 'Price'],
            ['Iron Shop', 'Vale', '3', 250],
            ['', '', '', 2],
            ['Hut Shop', 'Hill', '1', 'free'],
          ),
        ],
      }),
    )
    const found = chips(view.entries)
    expect(found).toEqual(expect.arrayContaining(['Store=Iron Shop', 'Location=Vale', 'Stock=3', 'Price=free']))
    expect(view.chips.filter((chip) => chip.valueKind === 'price').map((chip) => chip.valueCopper)).toEqual([250, 200])
    expect(lineTexts(view.entries)).toContain('Buy from Merchant')
  })

  test('turns quest tables into quest chips and keeps intro prose', () => {
    const view = presentSection(
      section('How to Obtain', ['Finish the long questline for the elder.', 'Quest', 'Type', 'Qty'], {
        tables: [table(['Quest', 'Type', 'Qty'], ['Dawn', 'Main', 1], ['', '', ''])],
        links: ['Extra link'],
      }),
    )
    expect(chips(view.entries)).toEqual(expect.arrayContaining(['Quest=Dawn', 'Type=Main', 'Qty=1']))
    expect(lineTexts(view.entries)).toContain('Extra link')
  })

  test('parses inline vendor headers when there is no table', () => {
    const view = presentSection(
      section('How to Obtain', ['Buy it.', 'Store', 'Location', 'Stock', 'Price', 'Iron Shop', 'only', 'on', 'Sundays', '.', 'Vale', '2', '300']),
    )
    expect(chips(view.entries)).toEqual(expect.arrayContaining(['Store=Iron Shop', 'Location=Vale', 'Stock=2']))
    expect(lineTexts(view.entries)).toContain('only on Sundays.')
  })

  test('falls back to plain tokens when the anchor is a quest header without tables', () => {
    const view = presentSection(section('How to Obtain', ['Reward from the hunt.']))
    expect(lineTexts(view.entries)).toEqual(['Reward from the hunt.'])
    const empty = presentSection(
      section('How to Obtain', [], { tables: [table(['Price'])] }),
    )
    expect(empty.entries).toEqual([])
  })

  test('keeps rebuy text that does not match the header or a full row', () => {
    expect(chips(presentSection(section('Rebuy from Merchant', ['Store', 'Stock'])).entries)).not.toContain('Price=')
    const short = presentSection(section('Rebuy from Merchant', ['Store', 'Location', 'Stock', 'Price', 'Hut']))
    expect(JSON.stringify(short.entries)).toContain('Hut')
    const odd = presentSection(
      section('Rebuy from Merchant', ['Tag', 'This is the long introduction to the merchant stall.', 'Store', 'Location', 'Stock', 'Price', 'Hut', 'Vale', '1', 'free']),
    )
    expect(chips(odd.entries)).toEqual(expect.arrayContaining(['Price=free', 'Tag=']))
  })
})

describe('other titled sections', () => {
  test('keeps run-on stat blocks verbatim', () => {
    const view = presentSection(section('Stats', ['Attack5Defense7 Attack Speed 3'], { lines: ['Attack5Defense7 Attack Speed 3'] }))
    expect(view.unsplittable).toEqual(view.storedLines)
  })

  test('pairs stat labels with values and ranges', () => {
    const view = presentSection(
      section('Stats', ['5', 'Attack', 'Defense', '1', '→', '3', 'Critical Rate', '2%', 'Weight +4', 'Guard Lv 2', 'Lonely', 'Press the button.']),
    )
    expect(lineTexts(view.entries)).toEqual(
      expect.arrayContaining(['Attack: 5', 'Critical Rate: 2%', 'Weight: +4', 'Lonely', 'Press the button.']),
    )
  })

  test('reads item stats with usable-by names and buy prices', () => {
    const view = presentSection(
      section('Item Stats', ['Usable by:', 'Kliff', ',', 'Damiane', 'Locked', 'Buy', '250', 'Sell', 'n/a', 'Source', 'Vale', 'gluedShopName42']),
    )
    expect(chips(view.entries)).toEqual(expect.arrayContaining(['Usable by:=Kliff, Damiane', 'Source=Vale', 'Sell=n/a']))
    expect(view.unsplittable).toContain('Glued Shop Name42')
  })

  test('reads mount stats from an untitled section', () => {
    const view = presentSection(section('', ['Health', '100', 'Stamina', '80', 'Swift']))
    expect(chips(view.entries)).toEqual(['Health=100', 'Stamina=80', 'Swift='])
  })

  test('routes location, socket, and list titles', () => {
    for (const title of ['Locations', 'Map Points', 'Location']) {
      expect(presentSection(section(title, ['Vale', 'Hill'])).entries.length).toBeGreaterThan(0)
    }
    const sockets = presentSection(section('Sockets (2)', ['Rune', 'Attack', '+5', 'Gem']))
    expect(lineTexts(sockets.entries)).toEqual(['Rune — Attack +5', 'Gem'])
    for (const title of ['NPC Trust Rewards', 'Dispatch Operations', 'Dropped By', 'Pet Gear']) {
      expect(presentSection(section(title, ['Wolf', '5% chance'])).entries.length).toBeGreaterThan(0)
    }
  })

  test('appends table headers, cells, and links that the tokens do not cover', () => {
    const view = presentSection(
      section('Notes', ['Alpha'], {
        tables: [{ headers: ['Alpha', 'Extraheader', ' '], rows: [{ cells: ['Cell text', 7, ''] }] }],
        links: ['Linked', ''],
      }),
    )
    expect(lineTexts(view.entries)).toEqual(expect.arrayContaining(['Extraheader', 'Cell text', '7', 'Linked']))
    expect(view.unsplittable).toEqual(expect.arrayContaining(['Extraheader', 'Linked']))
  })
})
