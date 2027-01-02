import { describe, expect, test } from 'vitest'
import { foodTrustRowMatchesSearch, parseFoodTrustRows, presentFoodTrustSection } from './foodTrustPresentation.ts'
import { foodTrustPointsEntryCount } from './compactListPresentation.ts'

describe('presentFoodTrustSection', () => {
  test('header-only favorite renders chip plus table rows', () => {
    const presented = presentFoodTrustSection(
      ['Ricefish', '+40', 'Dragonfly', '+35'],
      ['', ''],
      { name: 'Golden Apple', points: 100 },
    )
    expect(presented.chips.some((c) => c.foodTrustHeaderFavorite && c.label === 'Golden Apple')).toBe(true)
    const list = presented.entries.find((e) => e.kind === 'foodTrustList')
    expect(list?.kind).toBe('foodTrustList')
    if (list?.kind === 'foodTrustList') expect(list.rows).toHaveLength(2)
  })

  test('foodTrustRowMatchesSearch includes favorite boost text', () => {
    const row = { name: 'Hay', points: 35, pointsLabel: '+35', favoriteTrustPoints: 100 }
    expect(foodTrustRowMatchesSearch(row, 'hay')).toBe(true)
    expect(foodTrustRowMatchesSearch(row, 'favorite +100')).toBe(true)
    expect(foodTrustRowMatchesSearch(row, 'carrot')).toBe(false)
  })

  test('in-list favorite sets favoriteTrustPoints on the matching row', () => {
    const presented = presentFoodTrustSection(['Hay', '+35', 'Carrot', '+50'], ['favorite:100', ''])
    const list = presented.entries.find((e) => e.kind === 'foodTrustList')
    expect(list?.kind).toBe('foodTrustList')
    if (list?.kind === 'foodTrustList') {
      expect(list.rows[0]?.favoriteTrustPoints).toBe(100)
      expect(list.rows[0]?.pointsLabel).toBe('+35')
    }
    expect(foodTrustPointsEntryCount(presented)).toBe(2)
  })

  test('parseFoodTrustRows keeps unknown point tokens', () => {
    const rows = parseFoodTrustRows(['Mystery', 'TBD'])
    expect(rows[0]?.points).toBeNull()
    expect(rows[0]?.pointsLabel).toBe('TBD')
  })
})