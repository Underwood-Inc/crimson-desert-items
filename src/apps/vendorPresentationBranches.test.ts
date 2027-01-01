import { describe, expect, test } from 'vitest'
import {
  expandShopLabel,
  isBrokenStreetVendorParseRow,
  isCatalogShopRoleSeller,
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
    expect(isNamedFarmOrApiaryOwner('Pollengarth Farm Owner')).toBe(true)
    expect(isRegionShortGeneralToken('Her 1 General')).toBe(true)
    expect(isGenericVendorRoleSeller('Butcher')).toBe(true)
    expect(isCatalogShopRoleSeller('Greymane Equipment Shop')).toBe(true)
    expect(looksLikeSellerToken('Pollengarth Farm Owner')).toBe(true)
    expect(looksLikeSellerToken('Only at night')).toBe(false)
  })

  test('normalizes and matches vendor shop names safely', () => {
    const a = normalizeVendorShop('Delesyia Equipment Shop')
    const b = normalizeVendorShop('delesyia equipment shop')
    expect(vendorShopNamesMatch(a, b)).toBe(true)
    expect(vendorShopNamesMatch('aris', 'lapidarist')).toBe(false)
  })

  test('expands shop labels and sanitizes glued requirements', () => {
    expect(expandShopLabel('South 2 StreetVendor')).toContain('Southern Street Vendor')
    expect(expandShopLabel('Tavern', 'Mirage Merchant')).toContain('Tavern')
    expect(sanitizeShopDisplayName('Camp Shop 12.5 After quest')).not.toContain('After')
    const peeled = peelRequirementFromShopLabel('Demeniss Equipment Shop Trust 3 with Demeniss')
    expect(peeled.shop).toContain('Equipment Shop')
    expect(peeled.requirement).toMatch(/Trust/)
  })
})

describe('vendorPresentation line parsers', () => {
  test('parseSellerShopAfterRequirementLine extracts seller, shop, and price', () => {
    const rows = parseSellerShopAfterRequirementLine(
      'Leore Delesyia Equipment Shop After Expanding the camp 117000',
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0]?.priceText).toBeTruthy()
  })

  test('parse spaced and glued sold-by lines', () => {
    const spaced = parseSpacedSoldByLine('Leore Delesyia Equipment Shop 117000')
    expect(spaced[0]?.seller).toBe('Leore')
    expect(isMashedSoldBySpacedLine('Trust 3 with Demeniss 500')).toBe(true)
    expect(parseSpacedSoldByLine('Trust 3 with Demeniss 500')).toEqual([])

    const glued = parseGluedSellerShopRequirementLine(
      'Street Vendor Southern Street Vendor After Expanding 34',
    )
    expect(glued.length).toBeGreaterThan(0)
  })

  test('parse duplicate and mashed vendor tokens', () => {
    expect(
      parseDuplicateSellerSoldByLine('Pollengarth Apiary Owner Pollengarth Apiary Owner 20')[0]
        ?.seller,
    ).toContain('Pollengarth')
    expect(
      parseMashedDuplicateSoldByToken('Pollengarth Apiary OwnerPollengarth Apiary Owner20')?.priceText,
    ).toBe('20')
    expect(parseMashedSoldByToken('LeoreDelesyia Equipment Shop117000')?.seller).toBe('Leore')
    expect(
      parseMashedRecoverableLink('DemenissDemeniss Equipment Shop574')?.shop,
    ).toContain('Equipment')
  })

  test('detects broken rows and quest prose', () => {
    expect(isBrokenStreetVendorParseRow({ seller: 'Street', shop: 'Vendor', priceText: '1' })).toBe(
      true,
    )
    expect(isQuestRequirementProse('Trust 3 with Demeniss')).toBe(true)
    expect(
      isGluedPriceVendorRow({ seller: 'A', shop: 'Delesyia Equipment Shop', priceText: '100' }),
    ).toBeDefined()
  })

  test('pairVendorTokens groups seller, shop, and price triplets', () => {
    const paired = pairVendorTokens([
      'Southern Street Vendor',
      'Street Vendor #2',
      '500',
      'Leore',
      'Delesyia Equipment Shop',
      '117000',
    ])
    expect(paired.vendors.length).toBeGreaterThan(0)
    expect(paired.vendors.some((row) => row.seller === 'Leore' || row.shop.includes('Equipment'))).toBe(
      true,
    )
  })
})