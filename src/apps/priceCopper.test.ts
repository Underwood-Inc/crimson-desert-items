import { describe, expect, test } from 'vitest'
import {
  catalogSilverTextToCopper,
  metricPriceBaseToCopper,
  recoverableSectionTokenToCopper,
  refinementLevelPriceToCopper,
  scrapedRowToCopper,
  soldBySectionTokenToCopper,
} from '../molecules/catalog/priceCopper.ts'

describe('priceCopper conversions', () => {
  test('scrapedRowToCopper scales silver and rounds copper', () => {
    expect(scrapedRowToCopper(15.1, 'silver')).toBe(1510)
    expect(scrapedRowToCopper(320, null)).toBe(320)
    expect(scrapedRowToCopper(Number.NaN, 'copper')).toBe(0)
  })

  test('catalogSilverTextToCopper parses comma-decimal silver strings', () => {
    expect(catalogSilverTextToCopper('3,200.00')).toBe(320_000)
    expect(catalogSilverTextToCopper(12.5)).toBe(13)
    expect(catalogSilverTextToCopper(null)).toBeNull()
    expect(catalogSilverTextToCopper('')).toBeNull()
    expect(catalogSilverTextToCopper('not-a-number')).toBeNull()
  })

  test('metric and refinement level prices stay in copper', () => {
    expect(metricPriceBaseToCopper(1510)).toBe(1510)
    expect(metricPriceBaseToCopper(null)).toBeNull()
    expect(refinementLevelPriceToCopper(99.9)).toBe(100)
  })

  test('soldBySectionTokenToCopper disambiguates bare integers with known sell copper', () => {
    expect(soldBySectionTokenToCopper('15.1', null)).toBe(1510)
    expect(soldBySectionTokenToCopper('1510', 1510)).toBe(1510)
    expect(soldBySectionTokenToCopper('1510', 151_000)).toBe(151_000)
    expect(soldBySectionTokenToCopper('not price', null)).toBeNull()
    expect(soldBySectionTokenToCopper('  ', 10)).toBeNull()
    expect(recoverableSectionTokenToCopper('2,500', null)).toBe(2500)
  })
})