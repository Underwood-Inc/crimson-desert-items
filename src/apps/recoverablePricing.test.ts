import { describe, expect, test } from 'vitest'
import { labeledRecoverablePrices } from '../molecules/catalog/recoverablePricing.ts'

describe('recoverable pricing labels', () => {
  test('labels Ancient Shield recoverable token as sell value and shop purchase from scrape', () => {
    const prices = labeledRecoverablePrices('Delesyia Equipment Shop', '15.1', {
      silverPriceBase: 1510,
      vendorQuotes: [
        {
          value: 151_000,
          text: '151000',
          label: 'Delesyia Equipment Shop',
          currency: 'copper',
          kind: 'vendor',
        },
      ],
    })
    expect(prices).toEqual([
      { label: 'Sell price (silver)', priceText: '15.1' },
      { label: 'Vendor purchase price (silver)', priceText: '1510' },
    ])
  })

  test('labels integer recoverable token as silver sell and scraped vendor purchase', () => {
    const prices = labeledRecoverablePrices('Demeniss Equipment Shop', '5', {
      silverPriceBase: 2500,
      vendorQuotes: [
        {
          value: 50_000,
          text: '50000',
          label: 'Demeniss Equipment Shop',
          currency: 'copper',
          kind: 'vendor',
        },
      ],
    })
    expect(prices).toEqual([
      { label: 'Sell price (silver)', priceText: '5' },
      { label: 'Vendor purchase price (silver)', priceText: '500' },
    ])
  })
})