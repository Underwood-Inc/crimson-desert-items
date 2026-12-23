import { describe, expect, test } from 'vitest'
import { labeledRecoverablePrices } from '../molecules/catalog/recoverablePricing.ts'

describe('recoverable pricing labels', () => {
  test('labels Ancient Shield recoverable token as sell when it matches scraped sell', () => {
    const prices = labeledRecoverablePrices('Delesyia Equipment Shop', '15.1', {
      silverPriceBase: 1510,
      knownSellCopper: 1510,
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
      { label: 'Sell price', priceText: '15.1' },
      { label: 'Vendor purchase price', priceText: '1510', currency: 'silver' },
    ])
  })

  test('does not call an integer recoverable token a sell price when it disagrees with stored sell', () => {
    const prices = labeledRecoverablePrices('Demeniss Equipment Shop', '5', {
      silverPriceBase: 2500,
      knownSellCopper: 2500,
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
      { label: 'Recoverable price', priceText: '5' },
      { label: 'Vendor purchase price', priceText: '500', currency: 'silver' },
    ])
  })
})