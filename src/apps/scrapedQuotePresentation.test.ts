import { describe, expect, test } from 'vitest'
import { scrapedPriceLabel, scrapedQuotePlaceLabel } from '../molecules/catalog/scrapedQuotePresentation.ts'

describe('scrapedQuotePresentation', () => {
  test('hides internal listed labels beside amounts', () => {
    expect(
      scrapedQuotePlaceLabel({
        value: 1000,
        text: '1000',
        label: 'Listed price',
        currency: 'copper',
        kind: 'listed',
      }),
    ).toBeNull()
    expect(scrapedPriceLabel('listed', 'th.gl listed price')).toBe('Listed price')
  })
})