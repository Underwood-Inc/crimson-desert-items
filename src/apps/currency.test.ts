import { describe, expect, test } from 'vitest'
import {
  currencyIconPath,
  displayedCurrency,
  formatDisplayedCurrency,
  formatSilverPrice,
  toCopper,
} from '../molecules/catalog/currency.ts'

describe('copper and silver display', () => {
  test('converts with 100 copper = 1 silver', () => {
    expect(toCopper(1.18, 'silver')).toBeCloseTo(118)
    expect(toCopper(18, 'copper')).toBe(18)
  })

  test('shows copper below 1 silver and silver at or above 100 copper', () => {
    expect(formatDisplayedCurrency(118)).toBe('1.18 silver')
    expect(formatDisplayedCurrency(100)).toBe('1 silver')
    expect(formatDisplayedCurrency(58)).toBe('58 copper')
    expect(formatDisplayedCurrency(14)).toBe('14 copper')
    expect(formatDisplayedCurrency(8)).toBe('8 copper')
    expect(formatDisplayedCurrency(1.5)).toBe('1.5 copper')
    expect(formatDisplayedCurrency(1)).toBe('1 copper')
    expect(formatDisplayedCurrency(0)).toBe('0 copper')
    expect(formatDisplayedCurrency(-1)).toBe('-1 copper')
    expect(formatDisplayedCurrency(-104)).toBe('-1.04 silver')
    expect(displayedCurrency(1).unit).toBe('copper')
    expect(displayedCurrency(99).unit).toBe('copper')
    expect(displayedCurrency(100).unit).toBe('silver')
  })

  test('applies the same single-currency rule to Silver Price amounts', () => {
    expect(formatSilverPrice(152)).toBe('152 silver')
    expect(formatSilverPrice(1)).toBe('1 silver')
    expect(formatSilverPrice(0.01)).toBe('1 copper')
    expect(formatSilverPrice(0.005)).toBe('0.5 copper')
  })

  test('uses the bundled copper and silver coin icons', () => {
    expect(currencyIconPath('copper')).toBe('icons/coin_bronze.svg')
    expect(currencyIconPath('silver')).toBe('icons/coin_silver.svg')
  })
})
