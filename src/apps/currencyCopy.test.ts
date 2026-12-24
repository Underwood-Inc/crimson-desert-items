import { describe, expect, test } from 'vitest'
import { currencyUnitMatchesInCopy, isCurrencyUnitWordInCopy } from '../molecules/catalog/currencyCopy.ts'

describe('currency copy unit detection', () => {
  test('treats published currency phrases as unit words', () => {
    const text = 'Lowest vendor price published in copper or silver'
    expect(currencyUnitMatchesInCopy(text).map((hit) => hit.unit).sort()).toEqual(['copper', 'silver'])
  })

  test('does not treat Silver Gain Bonus as currency', () => {
    expect(isCurrencyUnitWordInCopy('Silver Gain Bonus', 0, 'Silver')).toBe(false)
    expect(currencyUnitMatchesInCopy('Silver Gain Bonus')).toEqual([])
  })

  test('does not treat item names with Silver or Copper as currency', () => {
    for (const name of [
      'Engraved Silver Necklace',
      'Silver Bullet',
      'Silverwolf Leather Armor',
      'Silver Fang',
    ]) {
      expect(currencyUnitMatchesInCopy(name)).toEqual([])
    }
  })

  test('still matches Silver Price and copper vendor copy', () => {
    expect(currencyUnitMatchesInCopy('Silver Price').map((h) => h.unit)).toEqual(['silver'])
    expect(currencyUnitMatchesInCopy('Copper vendor price unknown').map((h) => h.unit)).toEqual(['copper'])
    expect(currencyUnitMatchesInCopy('100 copper = 1 silver').map((h) => h.unit).sort()).toEqual(['copper', 'silver'])
  })
})