import { describe, expect, test } from 'vitest'
import {
  sellPriceRowFromCopper,
  sellPriceSectionEntry,
  sellPriceSectionEntryFromStoredToken,
} from '../molecules/catalog/sellPricePresentation.ts'

describe('sellPricePresentation', () => {
  test('builds vendor rows from copper and stored tokens', () => {
    expect(sellPriceRowFromCopper(900)).toEqual({ label: 'Sell price', copper: 900 })
    const entry = sellPriceSectionEntry(1200)
    expect(entry.kind).toBe('vendor')
    expect(entry.prices?.[0]?.copper).toBe(1200)
    const fromToken = sellPriceSectionEntryFromStoredToken('9000')
    expect(fromToken.prices).toHaveLength(1)
    expect(sellPriceSectionEntryFromStoredToken('not-a-price').prices).toEqual([])
  })
})