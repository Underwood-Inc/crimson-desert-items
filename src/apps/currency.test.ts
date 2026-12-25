import { describe, expect, test } from 'vitest'
import {
  displayedCurrency,
  formatDisplayedCurrency,
  formatSilverPrice,
  toCopper,
} from '../molecules/catalog/currency.ts'
import { currencyIconPath } from '../views/components/Price.tsx'

describe('copper and silver display', () => {
  test('converts with 100 copper = 1 silver', () => {
    expect(toCopper(1.18, 'silver')).toBeCloseTo(118)
    expect(toCopper(18, 'copper')).toBe(18)
  })

  test('shows copper only when amount is at most one copper, else silver', () => {
    expect(formatDisplayedCurrency(118)).toBe('1.18 silver')
    expect(formatDisplayedCurrency(100)).toBe('1 silver')
    expect(formatDisplayedCurrency(99)).toBe('0.99 silver')
    expect(formatDisplayedCurrency(58)).toBe('0.58 silver')
    expect(formatDisplayedCurrency(20)).toBe('0.2 silver')
    expect(formatDisplayedCurrency(14)).toBe('0.14 silver')
    expect(formatDisplayedCurrency(8)).toBe('0.08 silver')
    expect(formatDisplayedCurrency(56)).toBe('0.56 silver')
    expect(formatDisplayedCurrency(2)).toBe('0.02 silver')
    expect(formatDisplayedCurrency(1.5)).toBe('0.015 silver')
    expect(formatDisplayedCurrency(1)).toBe('1 copper')
    expect(formatDisplayedCurrency(0)).toBe('0 copper')
    expect(formatDisplayedCurrency(0.5)).toBe('0.5 copper')
    expect(formatDisplayedCurrency(-1)).toBe('-1 copper')
    expect(formatDisplayedCurrency(-104)).toBe('-1.04 silver')
    expect(displayedCurrency(1).unit).toBe('copper')
    expect(displayedCurrency(0).unit).toBe('copper')
    expect(displayedCurrency(-1).unit).toBe('copper')
    expect(displayedCurrency(2).unit).toBe('silver')
    expect(displayedCurrency(8).unit).toBe('silver')
    expect(displayedCurrency(20).unit).toBe('silver')
    expect(displayedCurrency(99).unit).toBe('silver')
    expect(displayedCurrency(100).unit).toBe('silver')
  })

  test('applies the same single-currency rule to Silver Price amounts', () => {
    expect(formatSilverPrice(152)).toBe('152 silver')
    expect(formatSilverPrice(1)).toBe('1 silver')
    expect(formatSilverPrice(0.01)).toBe('1 copper')
    expect(formatSilverPrice(0.005)).toBe('1 copper')
  })

  test('uses the bundled copper and silver coin icons', () => {
    expect(currencyIconPath('copper')).toMatch(/coin_bronze\.svg$/)
    expect(currencyIconPath('silver')).toMatch(/coin_silver\.svg$/)
    expect(currencyIconPath('copper')).toBe(currencyIconPath('copper'))
  })
})