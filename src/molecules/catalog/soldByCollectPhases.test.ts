import { describe, expect, test } from 'vitest'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { collectSoldByRowsPhaseBuild } from './soldByCollectPhasesBuild.ts'
import { collectSoldByRowsPhaseTwo } from './soldByCollectPhasesFinalize.ts'
import { collectSoldByRowsPhaseRefine } from './soldByCollectPhasesRefine.ts'
import { collectSoldByRows } from './soldByCollectRows.ts'
import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import type { VendorListingRow } from './vendorPresentation.ts'

const quote = (label: string, value: number, kind: 'vendor' | 'sell' = 'vendor'): ScrapedPriceQuote => ({
  kind,
  label,
  value,
  text: String(value),
  currency: 'copper',
})
const vendor = (seller: string, shop: string, copper?: number, requirement?: string): SoldByVendorRow => ({
  seller,
  shop,
  prices: copper == null ? [] : [{ label: 'Buy from vendor', copper }],
  ...(requirement ? { requirement } : {}),
})
const stored = (seller: string, shop: string, priceText?: string, requirement?: string): VendorListingRow => ({
  seller,
  shop,
  priceText,
  requirement,
})

function finalize(parts: Partial<SoldByCollectContinuation>) {
  return collectSoldByRowsPhaseTwo({
    vendorShopAliases: new Map(),
    vendorFullLines: [],
    separated: [],
    pairedStored: [],
    storedPairs: [],
    proseLines: [],
    sellCopper: null,
    vendorQuotes: [],
    readableBySeller: new Map(),
    catalogLinePool: [],
    requirementBySeller: new Map(),
    vendors: [],
    ...parts,
  } as SoldByCollectContinuation)
}

const names = (rows: SoldByVendorRow[]) => rows.map((row) => `${row.seller}@${row.shop}`)

describe('sold-by finalize phase', () => {
  const gate = 'Available after completing the quest Pollengarth Apiary'

  test('appends the Pollengarth apiary gate to Agnes at House Grace Tavern', () => {
    const { vendors } = finalize({
      catalogLinePool: [gate],
      vendors: [
        vendor('Agnes', 'House Grace Tavern', 4, 'Trust 2 with Agnes · Until you learn'),
        vendor('agnes', 'Old House Grace Tavern', 5),
        vendor('Agnes', 'New House Grace Tavern', 6, 'Pollengarth only'),
        vendor('Agnes', 'Corner Stall', 7),
        vendor('Bob', 'House Grace Tavern', 8),
      ],
    })
    const requirement = (shop: string, seller: string) =>
      vendors.find((row) => row.shop === shop && row.seller === seller)!.requirement
    expect(requirement('House Grace Tavern', 'Agnes')).toContain(gate)
    expect(requirement('Old House Grace Tavern', 'agnes')).toBe(gate)
    expect(requirement('New House Grace Tavern', 'Agnes')).toBe('Pollengarth only')
    expect(requirement('Corner Stall', 'Agnes')).toBeUndefined()
    expect(requirement('House Grace Tavern', 'Bob')).toBeUndefined()
  })

  test('keeps priceless rows only when they still identify a vendor', () => {
    const sellOnly: SoldByVendorRow = { seller: 'Sid', shop: '', prices: [{ label: 'Sell price', copper: 1 }] }
    const rows = [sellOnly, vendor('Old Owner', ''), vendor('', ''), vendor('', 'Lone Stall')]
    expect(names(finalize({ vendors: rows, vendorQuotes: [quote('x', 1)] }).vendors)).toEqual(['Old Owner@'])
    expect(names(finalize({ vendors: rows }).vendors).sort()).toEqual(['@Lone Stall', 'Old Owner@', 'Sid@'])
  })

  test('drops prose already represented by a vendor row', () => {
    const { proseLines } = finalize({
      pairedStored: [stored('Leore', 'Delesyia Equipment Shop'), stored('', 'x'), stored('Paid', 'y', '4')],
      vendors: [
        vendor('', 'Delesyia Equipment Shop', 9),
        vendor('', 'Greymane Castle Cook', 3),
        vendor('', "Bo's Provisioner's Shop", 2),
      ],
      proseLines: [
        'Cook',
        "Bo's Provisioner's Shop",
        'Unknown Trade Shop',
        'LeoreDelesyia Stall5',
        'Bo at Delesyia Equipment Shop',
        'Del Equipment',
        'Leore',
        'Southern Street Vendor',
        'Keep this note',
      ],
    })
    expect(proseLines).toEqual(['Keep this note'])
  })

  test('removes malformed, duplicate, and fragmentary rows', () => {
    const { vendors } = finalize({
      vendors: [
        vendor('A', 'Tavern 3', 1),
        vendor('B', '12 Carrots', 1),
        vendor('Street', 'Somewhere', 1),
        vendor('C', 'Vendor Southern Street Vendor', 1),
        vendor('Silvermoon Fishing Dock Vendor', '', 1),
        vendor('Bob', 'Silvermoon Fishing Dock Vendor', 2),
        vendor('Lone Fishing Dock Vendor', '', 3),
        vendor('', 'Del Tavern', 4),
        vendor('Dana', 'Del Tavern', 5),
        vendor('', 'Pai Tavern', 6),
        vendor('Every', 'x', 1),
        vendor('', 'Every seller stocks it:', 1),
        vendor('', 'Until your bag is fully expanded', 1),
        vendor('', 'blackmarket', 1),
        vendor('', 'Smuggler', 50),
        vendor('Zed', 'Saltroad Camp Smuggler', 50),
        vendor('', 'Cook', 70),
        vendor('Mia', 'Camp Cook', 71),
        vendor('', 'Shop', 1),
      ],
    })
    expect(names(vendors).sort()).toEqual(
      [
        'Bob@Silvermoon Fishing Dock Vendor',
        'Dana@Del Tavern',
        'Lone Fishing Dock Vendor@',
        'Mia@Camp Cook',
        'Zed@Saltroad Camp Smuggler',
        '@Pai Tavern',
      ].sort(),
    )
  })

  test('attributes Greymane Castle Cook rows to Ronnie and removes grocery duplicates', () => {
    const named = finalize({ separated: ['Ronnie'], vendors: [vendor('', 'Greymane Castle Cook', 3), vendor('', 'Cook', 9)] })
    expect(names(named.vendors)).toEqual(['Ronnie@Greymane Castle Cook'])

    const priced = finalize({
      vendors: [vendor('Ronnie', 'Greymane Castle Cook', 3), vendor('', 'Greymane Castle Cook', 3), vendor('Ronnie', 'Camp Grocery', 3)],
      storedPairs: [stored('Ronnie', 'Camp Grocery')],
    })
    expect(names(priced.vendors)).toEqual(['Ronnie@Greymane Castle Cook'])

    const other = finalize({
      storedPairs: [stored('Ronnie', 'x')],
      vendors: [vendor('', 'Greymane Castle Cook', 4), vendor('Ann', 'Somewhere', 1)],
    })
    expect(names(other.vendors)).toContain('Ronnie@Greymane Castle Cook')
  })

  test('preserves bag-capacity prose only for large vendor lists', () => {
    const always = ['Every seller stocks it:', 'Until your bag is fully expanded']
    const large = finalize({ catalogLinePool: ['Show all 30 vendors', ...always], vendorFullLines: [...always, 'noise'] })
    expect(large.proseLines).toEqual(always)
    const small = finalize({ catalogLinePool: always, vendorFullLines: always, proseLines: ['Every seller stocks it:'] })
    expect(small.proseLines).toEqual([])
    const listed = finalize({ separated: ['Every seller stocks it:'], proseLines: ['Every seller stocks it:'] })
    expect(listed.proseLines).toEqual(['Every seller stocks it:'])
    const long = finalize({
      separated: Array.from({ length: 40 }, () => 'x'),
      vendorFullLines: ['Every seller stocks it:'],
      proseLines: ['Every seller stocks it:'],
    })
    expect(long.proseLines).toEqual(['Every seller stocks it:'])
  })

  test('filters requirement fragments and structural tokens out of prose', () => {
    const { proseLines } = finalize({
      learnGate: 'Only at dusk · Until you learn it',
      globalAfterRequirement: 'After the global gate',
      requirementBySeller: new Map([['x', 'Per seller requirement']]),
      vendors: [vendor('Q', 'Somewhere', 1, 'Fragment one · A much longer requirement fragment')],
      proseLines: [
        'Alpha note · Beta note',
        'After the raid · Until dawn',
        '120',
        'Only at dusk',
        'After the global gate',
        'Per seller requirement',
        'Fragment one',
        'longer requirement fragment',
        'Trust 2 with Bo Until you learn',
        'Her 2 Owner',
        'Mirage Merchant',
        'South 2 StreetVendor',
      ],
    })
    expect(proseLines).toEqual(['Alpha note', 'Beta note', 'After the raid · Until dawn'])
  })

  test('names street vendors from adjacent tokens', () => {
    const { vendors } = finalize({
      separated: ['Nell', 'South 2 StreetVendor'],
      vendors: [vendor('', 'Southern Street Vendor #2', 5), vendor('', 'Southern Street Vendor #9', 6)],
    })
    expect(names(vendors)).toEqual(['Nell@Southern Street Vendor #2', '@Southern Street Vendor #9'])
  })

  test('merges rows with the same seller and shop and drops role rows shadowed by priced shops', () => {
    const { vendors } = finalize({
      vendors: [
        vendor('Greymane Equipment Shop', 'Greymane Castle Equipment Shop'),
        vendor('', 'Greymane Castle Equipment Shop', 5),
        vendor('Kay', 'Dock', 1),
        vendor('kay', 'dock', 2, 'Trust 1 with Kay'),
      ],
    })
    expect(vendors.filter((row) => row.shop === 'Greymane Castle Equipment Shop')).toHaveLength(1)
    const kay = vendors.filter((row) => row.seller.toLowerCase() === 'kay')
    expect(kay).toHaveLength(1)
    expect(kay[0]!.requirement).toBe('Trust 1 with Kay')
    expect(kay[0]!.prices.map((price) => price.copper).sort()).toEqual([1, 2])
  })

  test('clears the provisioner role when the consumables quote belongs to the shop', () => {
    const { vendors } = finalize({
      separated: ['Housing General'],
      vendorQuotes: [quote('Greymane Castle Consumables', 7)],
      vendors: [vendor("Greymane Provisioner's Shop", 'Greymane Castle Consumables', 7)],
    })
    expect(names(vendors)).toEqual(['@Greymane Castle Consumables'])
  })
})

const build = (tokens: string[], quotes: ScrapedPriceQuote[] = [], extra: string[] = [], full: string[] = []) =>
  collectSoldByRowsPhaseBuild(tokens, quotes, null, extra, new Map(), new Map(), full)

describe('sold-by build phase', () => {
  test('collects trust gates, windows, and supply contract requirements from catalog lines', () => {
    const mid = build(
      [
        'Trust 2 with Bo',
        'Until you learn the craft',
        'Trust 3 with Al',
        'After the raid',
        'Once you have the Supply Contract',
        'Until you have the Supply Contract',
        'Trust 4 with Cy Until you have the Supply Contract',
      ],
      [quote('Anything', 10, 'sell'), quote('Else', 10, 'sell')],
      ['Trust 5 with Di After the feast', 'After the moon', 'Until morning'],
    )
    expect(mid.trustByOwner.get('bo')).toBe('Trust 2 with Bo · Until you learn the craft')
    expect(mid.trustByOwner.get('al')).toContain('After the raid')
    expect([...mid.trustByOwner.keys()].some((who) => who.startsWith('cy'))).toBe(true)
    expect(mid.attachedRequirements.has('Once you have the Supply Contract')).toBe(true)
    expect(mid.sellCopper).toBe(10)
    expect(mid.globalVendorWindow).toContain('·')
  })

  test('ignores disagreeing sell quotes and falls back to the known sell price', () => {
    const mixed = collectSoldByRowsPhaseBuild(
      [],
      [quote('a', 1, 'sell'), quote('b', 2, 'sell')],
      9,
      [],
      new Map([['Bo', 'Long Readable Shop']]),
      new Map(),
      [],
    )
    expect(mixed.sellCopper).toBe(9)
    expect(mixed.readableBySeller.get('Bo')).toBe('Long Readable Shop')
    expect(build(['Until morning']).globalVendorWindow).toBe('Until morning')
  })

  test('drops stored buy prices that merely repeat the sell price', () => {
    const mid = collectSoldByRowsPhaseBuild(
      ['Bo', 'Delesyia Equipment Shop', '10'],
      [quote('Delesyia Equipment Shop', 500)],
      10,
      [],
      new Map(),
      new Map(),
      [],
    )
    expect([...mid.byShop.values()].flatMap((row) => row.prices).map((price) => price.copper)).not.toContain(10)
  })

  test('resolves bare Cook quotes to Ronnie from Greymane or camp grocery listings', () => {
    const rows = (tokens: string[]) => collectSoldByRows(tokens, [quote('Cook', 30)], null).vendors
    expect(rows(['Ronnie', 'Greymane Castle Cook', '30']).some((row) => row.seller === 'Ronnie')).toBe(true)
    expect(rows(['Ronnie', 'Camp Grocery', '30']).some((row) => row.seller === 'Ronnie')).toBe(true)
    expect(rows(['Camp Grocery', 'Housing Grocery']).length).toBeGreaterThan(0)
  })

  test('keeps unpriced black market sellers alongside their quoted smuggler price', () => {
    const { vendors } = collectSoldByRows(
      ['Zed', 'Salt BlackMarket', 'Bo', 'Delesyia Church'],
      [quote('Saltroad Camp Smuggler', 80)],
      null,
    )
    expect(vendors.some((row) => row.prices.some((price) => price.copper === 80))).toBe(true)
  })

  test('assigns orphan prices to unpriced stored sellers when nothing was scraped', () => {
    const { vendors } = collectSoldByRows(['Bo', 'Delesyia Church', 'x', '12', '14'], [], null)
    expect(vendors.some((row) => row.prices.length > 0)).toBe(true)
  })
})

function refine(options: {
  rows?: SoldByVendorRow[]
  storedPairs?: VendorListingRow[]
  pairedStored?: VendorListingRow[]
  vendorQuotes?: ScrapedPriceQuote[]
  readable?: [string, string][]
  sellerShops?: [string, string][]
  extra?: Record<string, unknown>
}) {
  const mid = build([], options.vendorQuotes ?? [])
  mid.storedPairs = options.storedPairs ?? []
  mid.pairedStored = options.pairedStored ?? []
  mid.readableBySeller = new Map(options.readable ?? [])
  mid.sellerReadableShops = new Map(options.sellerShops ?? [])
  mid.byShop = new Map((options.rows ?? []).map((row, index) => [String(index), row]))
  mid.upsertVendorRow = (seller, shop, copper) => {
    mid.byShop.set(`${seller}|${shop}|up`, vendor(seller, shop, copper))
  }
  Object.assign(mid, options.extra ?? {})
  return collectSoldByRowsPhaseRefine(mid)
}

describe('sold-by refine phase', () => {
  test('merges duplicate seller rows and keeps the longest requirement', () => {
    const { vendors } = refine({
      rows: [
        vendor('', 'Delesyia Church', 5),
        vendor('Bo', 'Delesyia Church', 5, 'Trust 1'),
        vendor('Bo', 'Delesyia Church', 5, 'Trust 1 with Delesyia'),
        vendor('Bo', 'Delesyia Church', 5, 'T'),
        vendor('Bo', 'Delesyia Church', 5),
      ],
    })
    expect(names(vendors).sort()).toEqual(['@Delesyia Church', 'Bo@Delesyia Church'])
    expect(vendors.find((row) => row.seller === 'Bo')!.requirement).toBe('Trust 1 with Delesyia')
  })

  test('attaches sellers from catalog shop roles, stored pairs, and the readable index', () => {
    const { vendors } = refine({
      storedPairs: [
        stored('Camp Grocery', 'Camp General'),
        stored('Leore', 'Delesyia Equipment Shop', '100'),
      ],
      rows: [
        vendor('', 'Camp Consumables', 2),
        vendor('', 'Delesyia Equipment Shop', 100),
        vendor('', 'Pailune Church', 3),
      ],
      sellerShops: [['Ivy', 'Pailune Church']],
    })
    expect(names(vendors)).toEqual(
      expect.arrayContaining(['Camp Grocery@Camp Consumables', 'Leore@Delesyia Equipment Shop', 'Ivy@Pailune Church']),
    )
  })

  test('does not claim a scraped role shop for a short General listing', () => {
    const { vendors } = refine({
      vendorQuotes: [quote('Camp Consumables', 2)],
      storedPairs: [stored('Camp Grocery', 'Camp General')],
      pairedStored: [stored('Camp Grocery', 'Camp General')],
      rows: [vendor('', 'Camp Consumables', 2)],
      sellerShops: [['Camp Grocery', 'Camp Consumables']],
    })
    expect(vendors.some((row) => row.seller === 'Camp Grocery' && row.prices.length > 0)).toBe(false)
  })

  test('upgrades short General shops to the seller readable provisioner', () => {
    const existing = refine({
      pairedStored: [stored('Bo', 'Her General')],
      readable: [['Bo', "Hernand Provisioner's Shop"]],
      rows: [vendor('Bo', 'Her General', 4)],
    })
    expect(names(existing.vendors)).toEqual(["Bo@Hernand Provisioner's Shop"])

    const added = refine({
      vendorQuotes: [quote("Hernand Provisioner's Shop", 6)],
      pairedStored: [stored('Al', 'Her General')],
      readable: [['Al', "Hernand Provisioner's Shop"]],
    })
    expect(added.vendors.some((row) => row.seller === 'Al')).toBe(true)

    const none = refine({ pairedStored: [stored('Al', 'Her General')], readable: [['Al', 'Somewhere']] })
    expect(none.vendors.every((row) => row.prices.length === 0)).toBe(true)
  })

  test('names numbered street vendors and applies global requirements', () => {
    const { vendors } = refine({
      rows: [
        vendor('Street Vendor', 'Southern Street Vendor #2', 5),
        vendor('', 'Hernand Furniture Shop', 6),
        vendor('Dalt', 'Hernand Barber Shop', 7),
        vendor('', "Bo's Provisioner's Shop", 8),
        vendor('', 'Camp Consumables', 9),
      ],
      extra: {
        separated: ['Nell', 'South 2 StreetVendor'],
        catalogLinePool: ['Only at night Until you learn it'],
        globalOnceYouKnow: 'Once you know Dalt',
        globalAfterRequirement: 'After Greymanes Reunited',
      },
    })
    const byShop = (shop: string) => vendors.find((row) => row.shop === shop)
    expect(byShop('Southern Street Vendor #2')?.seller).toBe('Nell')
    expect(byShop('Hernand Furniture Shop')?.requirement).toContain('Until you learn')
    expect(byShop('Hernand Barber Shop')?.requirement).toBe('Once you know Dalt')
    expect(byShop("Bo's Provisioner's Shop")?.requirement).toBe('After Greymanes Reunited')
    expect(byShop('Camp Consumables')?.requirement).toBe('After Greymanes Reunited')
  })

  test('spreads a shared vendor window but never a bag-capacity note', () => {
    const rows = () => [
      vendor('', 'Southern Street Vendor #2', 1),
      vendor('Bo', "Stargazers' Tavern", 2),
      vendor('', 'House Grace Tavern', 3),
    ]
    const windowed = refine({ rows: rows(), extra: { globalVendorWindow: 'After A Until B' } })
    expect(windowed.vendors.map((row) => row.requirement)).toEqual(Array(3).fill('After A Until B'))
    const bag = refine({ rows: rows(), extra: { globalVendorWindow: 'Until your bag is fully expanded' } })
    expect(bag.vendors.every((row) => !row.requirement)).toBe(true)
  })

  test('lists unpriced stored sellers once', () => {
    const { vendors } = refine({
      pairedStored: [stored('Her 2 Owner', ''), stored('Her 2 Owner', ''), stored('Paid', 'x', '3')],
    })
    expect(vendors.filter((row) => row.seller === 'Her 2 Owner')).toHaveLength(1)
  })
})
