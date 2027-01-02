import { describe, expect, test } from 'vitest'
import { itemTypeImageKey, slotImageKey } from '../views/containers/CatalogGroups.tsx'

describe('catalog group image keys', () => {
  test('slotImageKey joins category and slot', () => {
    expect(slotImageKey('Armor', 'Boots')).toBe('Armor\tBoots')
    expect(slotImageKey('Armor', null)).toBe('Armor\t')
  })

  test('itemTypeImageKey joins category, slot, and tier', () => {
    expect(itemTypeImageKey('Armor', 'Boots', 'Tier 1')).toBe('Armor\tBoots\tTier 1')
    expect(itemTypeImageKey('Armor', null, null)).toBe('Armor\t\t')
  })
})