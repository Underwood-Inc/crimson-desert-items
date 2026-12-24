import { describe, expect, test } from 'vitest'
import { inferSellCopper, parseThglItemPage, parseVendorLinkText } from '../../scripts/thgl-parse.mjs'

describe('th.gl price parsing', () => {
  test('reads copper and silver vendor link amounts', () => {
    expect(parseVendorLinkText('Southern Street Vendor #1 22 Copper')).toEqual({
      copper: 22,
      currency: 'copper',
      amountText: '22',
      vendorName: 'Southern Street Vendor #1',
    })
    expect(
      parseVendorLinkText(
        'Southern Street Vendor #112 Copper',
        '/db/vendors/vendor_store_south_1_streetvendor',
      ),
    ).toEqual({
      copper: 12,
      currency: 'copper',
      amountText: '12',
      vendorName: 'Southern Street Vendor #1',
    })
    expect(
      parseVendorLinkText(
        'Southern Street Vendor #12 Copper',
        '/db/vendors/vendor_store_south_1_streetvendor',
      ),
    ).toEqual({
      copper: 2,
      currency: 'copper',
      amountText: '2',
      vendorName: 'Southern Street Vendor #1',
    })
    expect(parseVendorLinkText('Patrigio\'s Secret Shop 1.20 Silver')).toEqual({
      copper: 120,
      currency: 'silver',
      amountText: '1.20',
      vendorName: "Patrigio's Secret Shop",
    })
  })

  test('parses iron ore style vendor list and sell price', () => {
    const item = parseThglItemPage({
      name: 'Iron Ore',
      href: '/db/materials/item_ironstone',
      category: 'materials',
      bodyText: 'Iron Ore\nPRICE\n18\nMAX STACK\n100\nSOLD BY\n',
      vendorLinkTexts: [
        { href: '/db/vendors/a', text: 'Camp Outfitter16 Copper' },
        { href: '/db/vendors/b', text: 'Hovels Smuggler36 Copper' },
      ],
    })
    expect(item.priceCopper).toBe(18)
    expect(item.vendors.map((v) => v.copper).sort((a, b) => a - b)).toEqual([16, 36])
    expect(inferSellCopper(item, { craftableOutput: false, cannotSell: false })).toBe(18)
  })

  test('uses PRICE as sell for craft outputs', () => {
    const item = parseThglItemPage({
      name: 'Honey Tea',
      href: '/db/consumables/item_honey_tea',
      category: 'consumables',
      bodyText: 'PRICE\n56',
      vendorLinkTexts: [{ href: '/db/vendors/x', text: 'Tavern56 Copper' }],
    })
    expect(inferSellCopper(item, { craftableOutput: true, cannotSell: false })).toBe(56)
  })

  test('skips PRICE when it matches sole vendor buy (potato-style)', () => {
    const item = parseThglItemPage({
      name: 'Potato',
      href: '/db/materials/item_potato',
      category: 'materials',
      bodyText: 'PRICE\n12',
      vendorLinkTexts: [{ href: '/db/vendors/x', text: 'Grocer12 Copper' }],
    })
    expect(item.priceCopper).toBe(12)
    expect(inferSellCopper(item, { craftableOutput: false, cannotSell: false })).toBeNull()
  })

  test('skips bank-only buy price for high-value trade goods', () => {
    const item = parseThglItemPage({
      name: 'Gold Bar',
      href: '/db/miscellaneous/item_goldbar',
      category: 'miscellaneous',
      bodyText: 'PRICE\n50000',
      vendorLinkTexts: [{ href: '/db/vendors/bank', text: 'Bank (Grover)50,000 Copper' }],
    })
    expect(inferSellCopper(item, { craftableOutput: false, cannotSell: false })).toBeNull()
  })
})