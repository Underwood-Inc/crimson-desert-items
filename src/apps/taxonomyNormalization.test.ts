import { describe, expect, test } from 'vitest'
import {
  isScrapedSubcategoryBadge,
  normalizeStoredSubcategory,
  normalizeTaxonomySubcategory,
} from '../molecules/catalog/taxonomyNormalization.ts'

describe('taxonomyNormalization', () => {
  test('flags scraped listing badges and normalizes drill subcategories', () => {
    expect(isScrapedSubcategoryBadge('NEW')).toBe(true)
    expect(isScrapedSubcategoryBadge('Chest Armor')).toBe(false)
    expect(normalizeTaxonomySubcategory('HOT')).toBe('')
    expect(normalizeTaxonomySubcategory('Chest Armor')).toBe('Chest Armor')
    expect(normalizeTaxonomySubcategory(null)).toBe('')
  })

  test('normalizes stored subcategories and alchemy consumable names', () => {
    expect(normalizeStoredSubcategory('', 'weapons', 'Axe')).toBeNull()
    expect(normalizeStoredSubcategory('UPDATED', 'weapons', 'Axe')).toBeNull()
    expect(
      normalizeStoredSubcategory('UPDATED', 'consumables', 'Alchemy Formula: Test Elixir'),
    ).toBe('Alchemy')
    expect(normalizeStoredSubcategory('Chest Armor', 'armor', 'Plate')).toBe('Chest Armor')
    expect(normalizeStoredSubcategory('HOT', 'consumables', 'Mega Potion')).toBe('Alchemy')
  })
})