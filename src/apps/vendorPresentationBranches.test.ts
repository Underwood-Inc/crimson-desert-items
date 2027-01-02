import { describe, expect, test } from 'vitest'
import {
  expandShopLabel,
  isBrokenStreetVendorParseRow,
  isCatalogShopRoleSeller,
  isFragmentaryVendorShopRow,
  isGenericVendorRoleSeller,
  isGluedPriceVendorRow,
  isMashedSoldBySpacedLine,
  isNamedFarmOrApiaryOwner,
  isOwnerShorthandToken,
  isQuestRequirementProse,
  isRegionShortGeneralToken,
  looksLikeSellerToken,
  normalizeVendorShop,
  pairVendorTokens,
  parseDuplicateSellerSoldByLine,
  parseGluedSellerShopRequirementLine,
  parseMashedDuplicateSoldByToken,
  parseMashedRecoverableLink,
  parseMashedSoldByToken,
  parseSellerShopAfterRequirementLine,
  parseSpacedSoldByLine,
  peelRequirementFromShopLabel,
  sanitizeShopDisplayName,
  vendorShopNamesMatch,
} from '../molecules/catalog/vendorPresentation.ts'

describe('vendorPresentation token classification', () => {
  test('classifies owner, region, and shop role tokens', () => {
    expect(isOwnerShorthandToken('Her 12 Owner')).toBe(true)
    expect(isOwnerShorthandToken('Old Mill 3 Owner')).toBe(true)
    expect(isNamedFarmOrApiaryOwner('Pollengarth Farm Owner')).toBe(true)
    expect(isRegionShortGeneralToken('Her 1 General')).toBe(true)
    expect(isGenericVendorRoleSeller('Butcher')).toBe(true)
    expect(isCatalogShopRoleSeller('Greymane Equipment Shop')).toBe(true)
    expect(isCatalogShopRoleSeller('')).toBe(false)
    expect(isCatalogShopRoleSeller('Camp Dog')).toBe(false)
  })

  test.each([
    ['Pollengarth Farm Owner', true],
    ['Mirage Merchant', true],
    ['Leore', true],
    ['', false],
    ['12', false],
    ['Only at night', false],
    ['Vendor', true],
    ['Hernand Furniture', false],
    ['Old Furniture', false],
    ['show all vendors', false],
    ['Show all vendors', false],
    ['Her 2 Owner', false],
    ['A sentence that keeps going on. And on', false],
    ['This one has more than five words here.', false],
    ['lowercase', false],
    ['Housing General', false],
    ['Delesyia Church', true],
  ])('treats %j as a seller name: %s', (token, expected) => {
    expect(looksLikeSellerToken(token)).toBe(expected)
  })

  test('normalizes and matches vendor shop names safely', () => {
    expect(vendorShopNamesMatch(normalizeVendorShop('Del Equipment'), 'delesyia equipment shop')).toBe(true)
    expect(vendorShopNamesMatch('equipment shop', 'delesyia equipment shop')).toBe(true)
    expect(vendorShopNamesMatch('aris', 'lapidarist')).toBe(false)
  })

  test('expands shorthand shop labels using the fuller hint when available', () => {
    expect(expandShopLabel('')).toBe('')
    expect(expandShopLabel('South 2 StreetVendor')).toBe('Southern Street Vendor #2')
    expect(expandShopLabel('North 1 StreetVendor')).toBe('Northern Street Vendor #1')
    expect(expandShopLabel('Desert 3 StreetVendor')).toBe('Desert Street Vendor #3')
    expect(expandShopLabel('Her 3 Owner', 'Bob Owner')).toBe('Bob Owner')
    expect(expandShopLabel('Dem Owner', 'A Owner')).toBe('A Owner')
    expect(expandShopLabel('Her 3 Owner', 'x')).toBe('Her 3 Owner')
    expect(expandShopLabel('Tavern (North)')).toBe('Tavern (North)')
    expect(expandShopLabel('Tavern', 'Mirage Merchant')).toBe('Tavern (Mirage Merchant)')
    expect(expandShopLabel('Tavern', 'Bo')).toBe('Tavern (Bo)')
    expect(expandShopLabel('Tavern', 'tavern')).toBe('Tavern')
    expect(expandShopLabel('Shop', 'Big Equipment Vendor')).toBe('Big Equipment Vendor')
    expect(sanitizeShopDisplayName('  ')).toBe('')
    expect(sanitizeShopDisplayName('Camp|Shop 12.5 After quest')).toBe('Camp Shop 12.5')
  })

  test('peels requirement prose off shop labels only when a real shop remains', () => {
    expect(peelRequirementFromShopLabel('')).toEqual({ shop: '' })
    expect(peelRequirementFromShopLabel('Demeniss Shop Trust 3 with Demeniss')).toEqual({
      shop: 'Demeniss Shop',
      requirement: 'Trust 3 with Demeniss',
    })
    expect(peelRequirementFromShopLabel('Forge Knowledge required')).toEqual({
      shop: 'Forge',
      requirement: 'Knowledge required',
    })
    expect(peelRequirementFromShopLabel('Ab After dark')).toEqual({ shop: 'Ab After dark' })
    expect(peelRequirementFromShopLabel('After dark')).toEqual({ shop: 'After dark' })
  })

  test('flags broken, glued, and quest-prose rows', () => {
    expect(isBrokenStreetVendorParseRow({ seller: 'Street', shop: 'x' })).toBe(true)
    expect(isBrokenStreetVendorParseRow({ seller: '', shop: 'Vendor Southern Street Vendor' })).toBe(true)
    expect(isBrokenStreetVendorParseRow({ seller: 'A', shop: 'Shop' })).toBe(false)
    expect(isMashedSoldBySpacedLine('After Expanding')).toBe(true)
    for (const line of ['Trust 3 with Demeniss', 'After the raid', 'Until dawn', 'While open']) {
      expect(isQuestRequirementProse(line)).toBe(true)
    }
    expect(isQuestRequirementProse('after x until y')).toBe(true)
    expect(isQuestRequirementProse(' ')).toBe(false)
    expect(isQuestRequirementProse('Leore')).toBe(false)
    const glued = (shop: string) => isGluedPriceVendorRow({ seller: 'A', shop })
    for (const shop of [
      '12 Carrots',
      'Trust 2 with Bo',
      'After Expanding',
      'A 5 Bob Barber Shop',
      'Smuggler 40',
      '40 Big Smuggler',
    ]) {
      expect(glued(shop)).toBe(true)
    }
    expect(glued('')).toBe(false)
    expect(glued('Delesyia Equipment Shop')).toBe(false)
  })

  test('drops shop-name fragments only when another row owns the full name at the same price', () => {
    const fragment = { seller: 'Hernand', shop: 'Barber Shop', priceText: '50' }
    const full = { seller: 'Dalt', shop: 'Hernand Barber Shop', priceText: '50' }
    expect(isFragmentaryVendorShopRow(fragment, [fragment, full])).toBe(true)
    expect(isFragmentaryVendorShopRow(fragment, [fragment, { ...full, priceText: '60' }])).toBe(false)
    expect(isFragmentaryVendorShopRow({ seller: 'H', shop: 'Barber Shop' }, [{ seller: 'D', shop: 'Hernand Barber Shop' }])).toBe(true)
    expect(isFragmentaryVendorShopRow({ seller: '', shop: 'Barber Shop' }, [full])).toBe(false)
    expect(isFragmentaryVendorShopRow({ seller: 'H', shop: 'Grocery' }, [full])).toBe(false)
  })
})

describe('vendorPresentation line parsers', () => {
  test('parses seller, shop, requirement, and price after a requirement line', () => {
    expect(parseSellerShopAfterRequirementLine('Show all 3 vendors')).toEqual([])
    expect(parseSellerShopAfterRequirementLine('Leore Delesyia Equipment Shop After the camp 117000')[0]).toMatchObject({
      seller: 'Leore',
      shop: 'Delesyia Equipment Shop',
      priceText: '117000',
      requirement: 'After the camp',
    })
    expect(parseSellerShopAfterRequirementLine('Street Big Shop 5')).toEqual([])
    expect(parseSellerShopAfterRequirementLine('Bo Vendor Shop 5')).toEqual([])
    expect(parseSellerShopAfterRequirementLine('Southern Street Vendor After the raid 34')).toContainEqual(
      expect.objectContaining({ seller: '', shop: 'Southern Street Vendor', requirement: 'After the raid' }),
    )
    expect(parseSellerShopAfterRequirementLine('Alpha Shop Bravo Big Shop 40')).toContainEqual(
      expect.objectContaining({ seller: '', priceText: '40' }),
    )
  })

  test('parses spaced sold-by lines and rejects mashed or headerless ones', () => {
    expect(parseSpacedSoldByLine('')).toEqual([])
    expect(parseSpacedSoldByLine('Trust 3 with Demeniss 500')).toEqual([])
    expect(parseSpacedSoldByLine('Bo Street Vendor Southern Street Vendor Shop 5')).toEqual([])
    expect(parseSpacedSoldByLine('Bo Cart 5')).toEqual([])
    expect(parseSpacedSoldByLine('Leore Delesyia Equipment Shop 117000 Camp Supply Shop 4')).toEqual([
      expect.objectContaining({ seller: 'Leore', shop: 'Delesyia Equipment Shop' }),
    ])
    expect(parseSpacedSoldByLine('Nora Shop 7')).toEqual([])
    expect(parseSpacedSoldByLine("Butcher Old Greymane Castle Tailor's Shop 9")).toEqual([
      expect.objectContaining({ seller: '', shop: "Greymane Castle Tailor's Shop" }),
    ])
  })

  test('parses glued requirement lines for street vendors and taverns', () => {
    expect(parseGluedSellerShopRequirementLine(' ')).toEqual([])
    expect(
      parseGluedSellerShopRequirementLine('Street VendorSouthern Street VendorAfter the raid34')[0],
    ).toMatchObject({ shop: 'Southern Street Vendor', requirement: 'After the raid', priceText: '34' })
    expect(parseGluedSellerShopRequirementLine("BoStargazers' TavernAfter dusk12")[0]).toMatchObject({
      seller: 'Bo',
      shop: "Stargazers' Tavern",
      priceText: '12',
    })
  })

  test('parses duplicated and mashed vendor tokens', () => {
    expect(parseDuplicateSellerSoldByLine('')).toEqual([])
    expect(parseDuplicateSellerSoldByLine('Bo Bo Trust 2 with Hernand 20 Al Al 4').map((row) => row.seller)).toEqual([
      'Bo',
      'Al',
    ])
    expect(parseMashedDuplicateSoldByToken('no price')).toBeNull()
    expect(parseMashedDuplicateSoldByToken('Bob RoeBob RoeTrust 2 with Hernand5')?.seller).toBe('Bob Roe')
    expect(parseMashedDuplicateSoldByToken('Apiary OwnerApiary Owner20')?.shop).toBe('Apiary Owner')
    expect(parseMashedDuplicateSoldByToken('abc12')).toBeNull()
    expect(parseMashedDuplicateSoldByToken('abcd12')).toBeNull()
    expect(parseMashedSoldByToken('LeoreDelesyia Equipment Shop117000')?.seller).toBe('Leore')
    expect(parseMashedSoldByToken('lowercase 5')).toBeNull()
  })

  test('splits mashed recoverable links into seller and shop', () => {
    expect(parseMashedRecoverableLink('nothing')).toBeNull()
    expect(parseMashedRecoverableLink('LeoreDemeniss Equipment Shop574')).toEqual({
      seller: 'Leore',
      shop: 'Demeniss Equipment Shop',
      priceText: '574',
    })
    expect(parseMashedRecoverableLink('LeoreEquipment Equipment Shop5')?.seller).toBeTruthy()
    expect(parseMashedRecoverableLink('LeoreEquipmentEquipment Shop5')?.shop).toBe('Equipment Shop')
    expect(parseMashedRecoverableLink("Bo Tailor's Shop9")).toEqual({
      seller: 'Bo',
      shop: "Tailor's Shop",
      priceText: '9',
    })
    expect(parseMashedRecoverableLink('Bo Grocer Shop 3')?.shop).toBe('Shop')
    expect(parseMashedRecoverableLink('Shop3')).toBeNull()
  })
})

const pair = (...tokens: string[]) => pairVendorTokens(tokens)
const vendorsOf = (...tokens: string[]) => pair(...tokens).vendors

describe('pairVendorTokens', () => {
  test('attaches requirements and prices to street vendors', () => {
    expect(vendorsOf('Southern Street Vendor', 'Southern Street Vendor #2', '500')).toEqual([
      expect.objectContaining({ shop: 'Southern Street Vendor #2', priceText: '500' }),
    ])
    expect(vendorsOf('Northern Street Vendor', '12')[0]).toMatchObject({ shop: 'Northern Street Vendor', priceText: '12' })
    expect(vendorsOf('Desert Street Vendor', 'After the raid', '12')[0]).toMatchObject({
      requirement: 'After the raid',
      priceText: '12',
    })
    expect(vendorsOf('Street Vendor', 'Southern Street Vendor', 'Until dawn', '8')[0]).toMatchObject({
      shop: 'Southern Street Vendor',
      requirement: 'Until dawn',
    })
    expect(vendorsOf('Street Vendor', 'North 2 StreetVendor', '8')[0]).toMatchObject({
      shop: 'Northern Street Vendor #2',
    })
    expect(vendorsOf('Street Vendor', 'South 1 StreetVendor', 'While open', '9')[0]).toMatchObject({
      shop: 'Southern Street Vendor #1',
      requirement: 'While open',
    })
    expect(pair('Street Vendor', 'Southern Street Vendor', 'Leore').vendors.length).toBeGreaterThan(0)
    expect(pair('Street Vendor', 'South 1 StreetVendor', 'Leore').vendors.length).toBeGreaterThan(0)
    expect(pair('Southern Street Vendor', 'Leore').vendors.length).toBeGreaterThan(0)
  })

  test('assigns trailing prices to the pending vendor and keeps prose as lines', () => {
    expect(vendorsOf('Pollengarth Farm Owner', 'After the raid', '30')).toEqual([
      expect.objectContaining({ seller: 'Pollengarth Farm Owner', priceText: '30' }),
    ])
    expect(vendorsOf('Her 2 Owner', '4')[0]).toMatchObject({ seller: 'Her 2 Owner', priceText: '4' })
    expect(pair('only lowercase', ',', '7').lines).toEqual(['only lowercase', ',', '7'])
  })

  test('recognizes context tags, shop-role sellers, and the sky galleon merchant', () => {
    expect(vendorsOf('Wool Merchant', 'Airship', '6')).toEqual([
      { seller: 'Wool Merchant', shop: 'Airship', priceText: '6', priceLabel: 'Buy from vendor' },
    ])
    expect(vendorsOf('Greymane Equipment Shop', 'Housing Equipment')[0]).toMatchObject({
      seller: 'Greymane Equipment Shop',
    })
    expect(vendorsOf('Camp Grocery', 'Camp General')[0]).toMatchObject({
      seller: 'Camp Grocery',
      shop: 'Camp Consumables',
    })
    expect(vendorsOf('Bo Jeweler', 'Housing Accessory')[0]).toMatchObject({ seller: 'Bo Jeweler' })
    expect(vendorsOf('Leore', 'Leore', 'Sky Galleon Vargon Merchant', 'Airship').at(-1)).toEqual({
      seller: 'Leore',
      shop: 'Sky Galleon Vargon Merchant',
    })
    expect(vendorsOf('Bram', 'Sky Galleon Vargon Merchant').at(-1)?.shop).toBe('Sky Galleon Vargon Merchant')
    expect(vendorsOf('Sky Galleon Vargon Merchant', '5')).toEqual([
      expect.objectContaining({ seller: '', priceText: '5' }),
    ])
  })

  test('pairs seller tokens with shops, duplicates, and prices', () => {
    expect(vendorsOf('Leore', 'Leore', 'x')).toHaveLength(1)
    expect(vendorsOf('Leore', 'Leore', '40')).toEqual([
      expect.objectContaining({ seller: 'Leore', shop: 'Leore', priceText: '40' }),
    ])
    expect(vendorsOf('Leore', 'Delesyia Equipment Shop', 'After the raid', '9')[0]).toMatchObject({
      shop: 'Delesyia Equipment Shop',
      requirement: 'After the raid',
      priceText: '9',
    })
    expect(vendorsOf('Leore', 'Delesyia Equipment Shop', 'Bram')[0]).toMatchObject({
      seller: 'Leore',
      shop: 'Delesyia Equipment Shop',
    })
    expect(vendorsOf('Leore', '15')[0]).toMatchObject({ seller: 'Leore', shop: '', priceText: '15' })
    expect(vendorsOf('Leore', 'Bram')[0]).toEqual({ seller: 'Leore', shop: 'Bram' })
    expect(vendorsOf('Leore', 'Big Farm Owner')[0]).toMatchObject({ seller: 'Leore' })
    expect(vendorsOf('Leore')).toEqual([{ seller: 'Leore', shop: '' }])
    expect(pair('???').lines).toEqual(['???'])
    expect(pair().vendors).toEqual([])
  })
})
