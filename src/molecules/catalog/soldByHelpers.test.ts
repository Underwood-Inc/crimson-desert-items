import { describe, expect, test } from 'vitest'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import {
  expandStoredSeparators,
  filterVendorListingRows,
  isSkippableProseLine,
  pricedRowsFromDuplicateTokens,
  sellerForStreetVendorFromTokens,
} from './soldByCollectParse.ts'
import {
  applyStoredRequirementsToVendors,
  attachRequirementsFromCatalogLines,
  sanitizeVendorRowRequirement,
  shopsMatchForStoredRequirement,
} from './soldByCollectRequirements.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import {
  collapseDuplicateBuyPrices,
  preferredVendorBuyPrices,
  pushUniquePrice,
  scrapedShopMatchesLabel,
  sortPrices,
  storedPriceIsSellLeak,
  vendorPriceLabel,
} from './soldByVendorPriceCore.ts'
import {
  collapseVendorRowsBySellerShop,
  dropRedundantPricelessSellerRows,
  ensureAllScrapedVendorQuotes,
  vendorRowMatchesScrapedQuote,
} from './soldByVendorRowMerge.ts'
import {
  buildSellerReadableProvisionerShop,
  canonicalProvisionerShop,
  catalogShopRoleSellerForShop,
  normalizeSellerShop,
  resolveBareRoleShopLabel,
  resolveScrapedVendorRow,
  ronnieGreymaneCookShop,
  rowMergeKey,
  sanitizeVendorSeller,
  sanitizeVendorShopLabel,
  sellerAdjacentToShopInTokens,
  sellerForShop,
  skipCatalogShopRoleSellerForScrapedRow,
  storedShopTokenForSeller,
} from './soldByVendorShop.ts'
import type { VendorListingRow } from './vendorPresentation.ts'

const none = new Map<string, string>()
const stored = (seller: string, shop: string, priceText?: string, requirement?: string): VendorListingRow => ({
  seller,
  shop,
  priceText,
  requirement,
})
const quote = (label: string, value: number): ScrapedPriceQuote => ({
  kind: 'vendor',
  label,
  value,
  text: String(value),
  currency: 'copper',
})
const sell = (label: string): ScrapedPriceQuote => ({ ...quote(label, 1), kind: 'sell' })
const row = (seller: string, shop: string, copper?: number, requirement?: string): SoldByVendorRow => ({
  seller,
  shop,
  prices: copper == null ? [] : [{ label: 'Buy from vendor', copper }],
  requirement,
})

describe('sold-by token parsing', () => {
  test('pairs duplicated seller tokens with a following price, skipping trust gates', () => {
    expect(pricedRowsFromDuplicateTokens(['Bo', 'Bo', 'Trust 2 with Bo', '5', 'Al', 'Al', 'x', '', '', '4'])).toEqual([
      expect.objectContaining({ seller: 'Bo', priceText: '5' }),
    ])
  })

  test('finds the seller before or after a numbered street vendor', () => {
    const shop = 'Southern Street Vendor #2'
    expect(sellerForStreetVendorFromTokens(['x'], 'Plain Shop')).toBe('')
    expect(sellerForStreetVendorFromTokens(['Nell', 'Street Vendor', '', 'South 2 StreetVendor'], shop)).toBe('Nell')
    expect(
      sellerForStreetVendorFromTokens(
        ['South 1 StreetVendor', 'South 2 StreetVendor', 'South 3 StreetVendor', 'Trust 1 with X', 'Her General', 'Vic'],
        shop,
      ),
    ).toBe('Vic')
    expect(sellerForStreetVendorFromTokens(['lower', 'South 2 StreetVendor', '50', 'Vic'], shop)).toBe('')
    expect(sellerForStreetVendorFromTokens(['South 2 StreetVendor', 'Street Vendor', 'Vic'], shop)).toBe('')
  })

  test('expands separators except inside quest requirements', () => {
    expect(expandStoredSeparators(['a · b', 'After x · Until y', ' · a', 'plain'])).toEqual([
      'a',
      'b',
      'After x · Until y',
      ' · a',
      'plain',
    ])
  })

  test('filters broken rows and structural prose', () => {
    expect(
      filterVendorListingRows([
        stored('Street', 'x'),
        stored('a', '12 x'),
        stored('Her 2 Owner', 'Big Farm Owner'),
        stored('Bo', 'Stall'),
      ]),
    ).toEqual([stored('Bo', 'Stall')])
    for (const line of [
      '',
      'Airship',
      'Show all 3 vendors',
      'Cook',
      'Camp Grocery',
      'Housing Grocery',
      'Tavern',
      'Desert Street Vendor',
      'Her 2 Owner',
      'Salt BlackMarket',
      'Mirage Merchant',
      'River Smuggler',
    ]) {
      expect(isSkippableProseLine(line), line).toBe(true)
    }
    expect(isSkippableProseLine('Bo at River Smuggler')).toBe(false)
  })
})

describe('sold-by price rules', () => {
  test('matches shops to scraped labels without conflating bare smugglers', () => {
    expect(scrapedShopMatchesLabel('Smuggler', 'Smuggler', none)).toBe(true)
    expect(scrapedShopMatchesLabel('Saltroad Camp Smuggler', 'Smuggler', none)).toBe(false)
    expect(scrapedShopMatchesLabel('Smuggler', 'Saltroad Camp Smuggler', none)).toBe(false)
  })

  test('prefers the buy price confirmed by a scraped shop or seller quote', () => {
    const prices = [
      { label: 'Buy from vendor', copper: 20 },
      { label: 'Buy from vendor', copper: 10 },
      { label: 'Sell price', copper: 1 },
    ]
    const shop = row('Bo', 'Delesyia Church')
    expect(preferredVendorBuyPrices(shop, prices.slice(2), [])).toEqual([])
    expect(preferredVendorBuyPrices(shop, prices, [sell('x'), quote('Delesyia Church', 20)])).toEqual([prices[0]])
    expect(preferredVendorBuyPrices(shop, prices, [quote('Delesyia Church', 99)])).toEqual([prices[1]])
    expect(preferredVendorBuyPrices(shop, prices, [sell('x'), quote('Elsewhere (Bo)', 20)])[0]!.copper).toBeLessThanOrEqual(20)
  })

  test('treats a stored price equal to the sell price as a leak only when a quote disagrees', () => {
    expect(storedPriceIsSellLeak(5, null, [], 'x', none)).toBe(false)
    expect(storedPriceIsSellLeak(5, 5, [sell('x'), quote('Other Place', 9)], 'Delesyia Church', none)).toBe(false)
    expect(storedPriceIsSellLeak(5, 5, [quote('Delesyia Church', 9)], 'Delesyia Church', none)).toBe(true)
    expect(storedPriceIsSellLeak(5, 5, [quote('Delesyia Church', 5)], 'Delesyia Church', none)).toBe(false)
  })

  test('labels, sorts, and dedupes prices', () => {
    expect(vendorPriceLabel(1, null, 'x', 'sell')).toBe('Sell price')
    expect(vendorPriceLabel(5, 10, 'Hernand Equipment Shop')).toBe('Buy from vendor')
    expect(vendorPriceLabel(5000, 10, 'Hernand Equipment Shop')).toBe('Buyback price')
    expect(vendorPriceLabel(100, 50, 'Hernand Equipment Shop')).toBe('Buy from vendor')
    expect(vendorPriceLabel(100, null, 'Hernand Equipment Shop')).toBe('Buyback price')

    const target = row('a', 'b', 500)
    pushUniquePrice(target, 'Buy from vendor', 5)
    pushUniquePrice(target, 'Buy from vendor', 500)
    expect(target.prices).toEqual([{ label: 'Buy from vendor', copper: 500 }])
    pushUniquePrice(target, 'Buy from vendor', 50000)
    expect(target.prices[0]!.copper).toBe(50000)
    const collapsed = collapseDuplicateBuyPrices({
      ...target,
      prices: [
        { label: 'Buy from vendor', copper: 1 },
        { label: 'Buy from vendor', copper: 3 },
        { label: 'Buy from vendor', copper: 2 },
      ],
    })
    expect(collapsed.prices).toEqual([{ label: 'Buy from vendor', copper: 3 }])
    expect(
      sortPrices([
        { label: 'Other', copper: 1 },
        { label: 'Buy from vendor', copper: 2 },
        { label: 'Buyback price', copper: 3 },
        { label: 'Sell price', copper: 4 },
      ]).map((price) => price.label),
    ).toEqual(['Sell price', 'Buyback price', 'Buy from vendor', 'Other'])
  })
})

describe('sold-by shop resolution', () => {
  test('finds sellers adjacent to a shop token', () => {
    expect(sellerAdjacentToShopInTokens(['5', 'x', '', 'Bo', 'Delesyia Church'], 'Delesyia Church', none)).toBe('Bo')
    expect(sellerAdjacentToShopInTokens(['A'.repeat(41), 'Delesyia Church'], 'Delesyia Church', none)).toBe('')
  })

  test('resolves scraped quotes through stored pairs, equipment shops, and catalog tokens', () => {
    expect(resolveScrapedVendorRow('Her Provisioner Shop', [stored('Bo', 'Her General', '5')], 5, new Map(), none)).toBeDefined()
    expect(
      resolveScrapedVendorRow('Hernand General', [stored('Bo', 'Hernand General', '5')], 5, new Map(), none),
    ).toEqual({ seller: '', shop: 'Hernand General' })
    expect(
      resolveScrapedVendorRow(
        'Equipment Shop',
        [stored('', 'x', '5'), stored('No', 'x'), stored('Cheap', 'Her Equipment', '4'), stored('Al', 'Cart', '5'), stored('Bo', 'Her Equipment', '5')],
        5,
        new Map(),
        none,
      ).seller,
    ).toBeTruthy()
    expect(
      resolveScrapedVendorRow('Equipment Shop', [stored('', 'x'), stored('Bo', 'Her Equipment', '4')], 5, new Map(), none),
    ).toEqual({ seller: 'Bo', shop: 'Hernand Equipment Shop' })
    expect(resolveScrapedVendorRow('Delesyia Church', [], 5, new Map(), none, ['Vic', 'Del Church']).seller).toBe('Vic')
    expect(resolveScrapedVendorRow('Nowhere', [], 5, new Map(), none)).toEqual({ seller: '', shop: 'Nowhere' })
  })

  test('matches sellers by price, alias, smuggler key, and street number', () => {
    const pairs = [
      stored('', 'Delesyia Church', '5'),
      stored('No', 'Delesyia Church', '6'),
      stored('Bo', 'Del Church', '5'),
      stored('', 'x'),
      stored('Sal', 'South 3 StreetVendor'),
    ]
    expect(sellerForShop('Delesyia Church', pairs, 5)).toBe('Bo')
    expect(sellerForShop('Delesyia Church', pairs)).toBe('No')
    expect(sellerForShop('Southern Street Vendor #3', pairs)).toBe('Sal')
    expect(sellerForShop('Desert Street Vendor #8', pairs)).toBe('')
    expect(catalogShopRoleSellerForShop('Camp Consumables', [stored('Bo', 'x'), stored('Camp Grocery', 'Camp General')], none)).toBe('Camp Grocery')
    expect(catalogShopRoleSellerForShop('Elsewhere', [stored('Camp Grocery', 'Camp General')], none)).toBe('')
  })

  test('skips role sellers only when a short General token was quoted by name', () => {
    const quotes = [quote('Camp Consumables', 1)]
    expect(skipCatalogShopRoleSellerForScrapedRow('Bo', 'Camp General', 'Camp Consumables', quotes, none)).toBe(false)
    expect(skipCatalogShopRoleSellerForScrapedRow('Camp Grocery', 'Camp Stall', 'Camp Consumables', quotes, none)).toBe(false)
    expect(skipCatalogShopRoleSellerForScrapedRow('Camp Grocery', 'Camp General', 'Nowhere', quotes, none)).toBe(false)
    expect(skipCatalogShopRoleSellerForScrapedRow('Camp Grocery', 'Camp General', 'Camp Consumables', quotes, none)).toBe(true)
  })

  test('normalizes seller and shop labels', () => {
    expect(ronnieGreymaneCookShop('Bo', 'Camp Grocery', [])).toBe('Camp Grocery')
    expect(ronnieGreymaneCookShop('Ronnie', 'Camp Grocery', [])).toBe('Camp Grocery')
    expect(ronnieGreymaneCookShop('Ronnie', 'Camp Grocery', [], ['Greymane Cook'])).toBe('Greymane Castle Cook')
    expect(sanitizeVendorShopLabel(' ')).toBe('')
    expect(sanitizeVendorShopLabel('store_her_general')).not.toContain('_')
    expect(normalizeSellerShop('Bo', '')).toEqual({ seller: 'Bo', shop: '' })
    expect(normalizeSellerShop('', 'Stall')).toEqual({ seller: '', shop: 'Stall' })
    expect(normalizeSellerShop('Stall', 'stall')).toEqual({ seller: 'Stall', shop: '' })
    expect(normalizeSellerShop('Del Church', 'Delesyia Church')).toEqual({ seller: 'Del Church', shop: '' })
    expect(normalizeSellerShop('Greymane Equipment Shop', 'Greymane Castle Equipment Shop').shop).toBe(
      'Greymane Castle Equipment Shop',
    )
    expect(sanitizeVendorSeller('', 'x')).toBe('')
    expect(sanitizeVendorSeller('Street Vendor', 'Southern Street Vendor')).toBe('')
    expect(sanitizeVendorSeller('Butcher', 'x')).toBe('')
    expect(sanitizeVendorSeller('Her General', 'Desert Street Vendor')).toBe('')
    expect(sanitizeVendorSeller('Southern Street Vendor', 'Southern Street Vendor #1')).toBe('')
    expect(sanitizeVendorSeller('store_bo', 'x')).not.toContain('store_')
  })

  test('remembers readable priced shops per seller', () => {
    const map = buildSellerReadableProvisionerShop([
      stored('', 'Delesyia Church', '1'),
      stored('Bo', 'Her General', '1'),
      stored('Bo', 'Plain Stall', '1'),
      stored('Bo', 'Her Butcher', '1'),
      stored('Bo', 'Pai Butcher', '1'),
    ])
    expect(map.get('Bo')).toBe('Hernand Butchery')
    expect(storedShopTokenForSeller(' ', [])).toBeNull()
    expect(storedShopTokenForSeller('Bo', [stored('Bo', 'x'), stored('Bo', 'Camp Grocery')])).toBe('Camp Grocery')
    expect(storedShopTokenForSeller('Bo', [stored('Bo', 'x'), stored('Bo', 'Cattower Shop')])).toBe('Cattower Shop')
    expect(storedShopTokenForSeller('Bo', [])).toBeNull()
  })

  test('expands bare role shops from seller context', () => {
    const bare = (seller: string, shop: string, pairs: VendorListingRow[] = [], readable: [string, string][] = []) =>
      resolveBareRoleShopLabel(seller, shop, new Map(readable), pairs)
    expect(bare('Bo', 'Stall')).toBe('Stall')
    expect(bare('Bo', 'Cook', [stored('Bo', 'Her Butcher')])).toBe('Hernand Butchery')
    expect(bare('Bo', 'Tavern')).toBe('Tavern (Bo)')
    expect(bare('Bo', 'Smuggler', [], [['Bo', 'River Smuggler']])).toBe('River Smuggler')
    expect(bare('Bo', 'Smuggler', [stored('Al', 'x'), stored('Bo', 'Salt BlackMarket')])).toBe('Saltroad Camp Smuggler')
    expect(bare('', 'Smuggler', [stored('Al', 'Odd BlackMarket')], [['Al', 'River Smuggler']])).toBe('River Smuggler')
    expect(bare('', 'Smuggler')).toBe('Smuggler')
  })

  test('canonicalizes shop names using stored and readable context', () => {
    const canon = (seller: string, shop: string, readable: [string, string][] = [], pairs: VendorListingRow[] = []) =>
      canonicalProvisionerShop(seller, shop, new Map(readable), none, pairs)
    expect(canon('Ava', 'Tavern (Ava)', [], [stored('Ava', 'Pai Tavern')])).toBe('Pai Tavern')
    expect(canon('Anne', 'Tavern (Anne)', [], [stored('Anne', 'Del Tavern')])).toContain('Tavern')
    expect(canon('Bo', 'Pet Furniture Shop', [], [stored('Bo', 'Cattower Shop')])).toBe('Cattower Shop')
    expect(canon('Bo', 'Tavern (x)', [], [stored('Bo', 'Her Tavern')])).toBe("Stargazers' Tavern")
    expect(canon('Bo', 'Salt BlackMarket', [['Bo', 'River Smuggler']])).toBeTruthy()
    expect(canon('Bo', 'X BlackMarket', [['Bo', 'River Smuggler']])).toBe('River Smuggler')
    expect(canon('Bo', 'Her General', [['Bo', 'Hernand Provisioner']])).toBe('Hernand Provisioner')
    expect(canon('Bo', 'Rex Leather', [['Bo', 'Rex Tanner']])).toBe('Rex Tanner')
    expect(canon('Bo', 'Rex Costume', [['Bo', "Rex Tailor's Shop"]])).toBe("Rex Tailor's Shop")
    expect(canon('Bo', 'Stall', [['Bo', 'Stall 12']])).toBe('Stall')
    expect(canon('Bo', 'Stall', [['Bo', 'Tavern Tavern']])).toBe('Stall')
    expect(canon('', 'Alpha Shop Bravo Long Shop')).toContain('Shop')
    expect(rowMergeKey('Bo', 'Stall', null, new Map(), none)).toBe('bo|stall|')
  })
})

describe('sold-by requirements', () => {
  test('matches street vendors by region', () => {
    expect(shopsMatchForStoredRequirement('', 'x')).toBe(false)
    expect(shopsMatchForStoredRequirement('Southern Street Vendor #1', 'Southern Street Vendor #2')).toBe(true)
    expect(shopsMatchForStoredRequirement('Southern Street Vendor', 'Northern Street Vendor')).toBe(false)
    expect(shopsMatchForStoredRequirement('Alpha Street Vendor', 'Beta Street Vendor')).toBe(false)
    expect(shopsMatchForStoredRequirement('Alpha', 'Bravo')).toBe(false)
  })

  test('applies stored requirements by shop, seller, and shared venues', () => {
    const vendors = [
      row('Bo', 'Elsewhere'),
      row('', "Stargazers' Tavern"),
      row('Cy', "Stargazers' Tavern"),
      row('', 'Desert Street Vendor #4'),
    ]
    applyStoredRequirementsToVendors(
      [
        stored('Bo', 'Nowhere Stall', undefined, 'for Bo'),
        stored('Zed', "Stargazers' Tavern", undefined, 'shared'),
        stored('', 'Desert Street Vendor', undefined, 'street'),
        stored('x', 'y'),
      ],
      vendors,
      new Map(),
      none,
    )
    expect(vendors.map((vendor) => vendor.requirement)).toEqual(['for Bo', 'shared', 'shared', 'street'])
  })

  test('attaches trust and supply contract lines to matching vendors', () => {
    const vendors = [
      row('Bo', 'Stall', 1),
      row('', 'Hernand Church', 1),
      row('', "Rex Tailor's Shop", 1, 'first'),
      row('', 'Camp Outfitter', 1),
      row('', 'Costume Shop', 1, 'has Supply Contract'),
      row('Di', 'Stall 2'),
    ]
    attachRequirementsFromCatalogLines(
      [
        ' ',
        'Trust 2 with Bo',
        'Trust 2 with Hernand Church',
        'Trust 2 with Nobody',
        'Once you have the Supply Contract',
        'Trust 3 with Di · Until you have the Supply Contract',
      ],
      vendors,
      new Map(),
      none,
    )
    expect(vendors[0]!.requirement).toBe('Trust 2 with Bo')
    expect(vendors[1]!.requirement).toBe('Trust 2 with Hernand Church')
    expect(vendors[2]!.requirement).toBe('first · Once you have the Supply Contract')
    expect(vendors[3]!.requirement).toBe('Once you have the Supply Contract')
    expect(vendors[4]!.requirement).toBe('has Supply Contract')
    expect(vendors[5]!.requirement).toContain('Trust 3 with Di')
  })

  test('drops requirement fragments belonging to other sellers and shops', () => {
    const clean = (requirement: string | undefined, seller = 'Bo', shop = 'Hernand Provisioner Shop') => {
      const target = row(seller, shop, 1, requirement)
      sanitizeVendorRowRequirement(target)
      return target.requirement
    }
    expect(clean(undefined)).toBeUndefined()
    expect(clean('single')).toBe('single')
    expect(clean('Trust 1 with Al · Until you learn')).toBe('Trust 1 with Al · Until you learn')
    expect(clean('Once you have a Supply Contract · Trust 1 with Bo · Trust 1 with Al · plain')).toBe(
      'Once you have a Supply Contract · Trust 1 with Bo · plain',
    )
    expect(clean('Trust 1 with Hernand Provisioner Shop · Another Long Trading Company Shop')).toBe(
      'Trust 1 with Hernand Provisioner Shop',
    )
    expect(clean("Pai Provisioner's Shop · Trust 2 with Al")).toBeUndefined()
  })
})

describe('sold-by row merging', () => {
  test('drops priceless duplicates of priced sellers unless gated', () => {
    const vendors = [row('Bo', 'a', 5), row('bo', 'b'), row('Bo', 'c', undefined, 'gate'), row('', 'd'), row('Cy', 'e')]
    expect(dropRedundantPricelessSellerRows(vendors).map((vendor) => vendor.shop)).toEqual(['a', 'c', 'd', 'e'])
  })

  test('matches rows to scraped quotes by seller, shop, and farm owners', () => {
    const match = (seller: string, shop: string, label: string) =>
      vendorRowMatchesScrapedQuote(row(seller, shop, 5), label, 5, new Map(), none, [])
    expect(vendorRowMatchesScrapedQuote(row('a', 'b', 1), 'b', 5, new Map(), none, [])).toBe(false)
    expect(match('Bo', 'Delesyia Church', 'Delesyia Church (Bo)')).toBe(true)
    expect(match('Bo', 'Stall', 'Pailune Church (Bo)')).toBe(false)
    expect(match('', 'Delesyia Church', 'Delesyia Church (Bo)')).toBe(true)
    expect(match('Al', 'Delesyia Church', 'Delesyia Church (Bo)')).toBe(false)
    expect(match('', 'Delesyia Church', 'Delesyia Church')).toBe(true)
  })

  test('collapses rows and prunes unpriced sellers when quotes exist', () => {
    const merged = collapseVendorRowsBySellerShop(
      [row('', 'Stall', 5), row('', 'Stall', 6, 'gate'), row('Bo', 'Cart'), row('Cy', 'Yard', 1)],
      new Map(),
      none,
      [],
      null,
      [quote('Stall', 6)],
    )
    expect(merged.map((vendor) => vendor.shop)).toEqual(['Stall', 'Yard'])
    expect(merged[0]).toMatchObject({ requirement: 'gate', prices: [{ copper: 6 }] })
  })

  test('synthesizes a row for every scraped quote that no vendor covers', () => {
    const ensure = (label: string, pairs: VendorListingRow[], separated: string[] = []) =>
      ensureAllScrapedVendorQuotes([], [quote(label, 7)], null, pairs, new Map(), none, separated)[0]!
    expect(ensure('Delesyia Church (Bo)', []).seller).toBe('Bo')
    expect(ensure('Delesyia Church', [stored('Al', 'Delesyia Church')]).seller).toBe('Al')
    expect(ensure('Cook', [stored('Ronnie', 'Cook')]).seller).toBe('Ronnie')
    expect(ensure('Cook', [stored('Mia', 'Camp Grocery')], ['Mia']).seller).toBe('Mia')
    expect(ensure('Cook', []).shop).toBe('Cook')
    expect(ensure('Pet Furniture Shop', [stored('Markan', 'Cattower Shop')]).seller).toBe('Markan')
    expect(ensure('Pet Furniture Shop (Markan)', [stored('Markan', 'Cattower Shop')]).shop).toBe('Cattower Shop')
    expect(ensure('River Smuggler', [stored('Zed', 'River BlackMarket')]).seller).toBeDefined()
    expect(ensure('Saltroad Camp Smuggler', [stored('Zed', 'Salt BlackMarket')]).seller).toBe('Zed')
    expect(ensure('Southern Street Vendor #2', [], ['Nell', 'South 2 StreetVendor']).seller).toBe('Nell')
  })
})
