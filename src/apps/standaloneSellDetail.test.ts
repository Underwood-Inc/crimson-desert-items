import { describe, expect, test } from 'vitest'
import { shouldPresentStandaloneSellPrice } from '../molecules/catalog/standaloneSellDetail.ts'

describe('shouldPresentStandaloneSellPrice', () => {
  test('skips when Sold By section exists', () => {
    expect(
      shouldPresentStandaloneSellPrice(false, null, new Set(['Sold By']), 300),
    ).toBe(false)
  })

  test('skips cannot-sell items', () => {
    expect(shouldPresentStandaloneSellPrice(true, null, new Set(), 100)).toBe(false)
  })
})