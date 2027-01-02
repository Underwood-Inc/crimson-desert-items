import { describe, expect, test } from 'vitest'
import {
  presentSection,
  section,
  shownText,
  tokenVisible,
  tokenVisibleInPresentation,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view token visibility branches', () => {
  test('tokenVisibleInPresentation handles polished stat labels on a real section', () => {
    const presented = presentSection(section('sorcerers-staff', 'Stats'))
    const shown = shownText(presented)
    const sampleToken = presented.storedLines[0] ?? presented.chips[0]?.stored ?? 'Attack'
    expect(tokenVisibleInPresentation(sampleToken, shown, presented)).toBe(true)
  })

  test('tokenVisible covers sold by price, trust, and vendor role tokens', () => {
    const shown =
      'Buy from vendor at Southern Street Vendor Sell price 1200 Trust 3 with Demeniss Supply Contract required'
    expect(tokenVisible('1200', shown, 'Sold By')).toBe(true)
    expect(tokenVisible('Trust 3 with Demeniss · Supply Contract required', shown, 'Sold By')).toBe(true)
    expect(tokenVisible('Street Vendor', shown, 'Sold By')).toBe(true)
    expect(tokenVisible('Southern Street Vendor', shown, 'Sold By')).toBe(true)
    expect(tokenVisible('Her 12 Owner', shown, 'Sold By')).toBe(true)
  })

  test('tokenVisible covers crafting recipe quantity and station aliases', () => {
    const shown = 'Crafted at Campfire Frying Pan 3 × Tough Meat Qty Alternatives'
    expect(tokenVisible('x3', shown, 'Crafting Recipe')).toBe(true)
    expect(tokenVisible('Crafting Station', shown, 'Crafting Recipe')).toBe(true)
    expect(tokenVisible('Cook WildFryingpan', shown, 'Crafting Recipes')).toBe(true)
    expect(tokenVisible('Qty', shown, 'Crafting Recipe')).toBe(true)
    expect(tokenVisible('Materials', shown, 'Crafting Recipes')).toBe(true)
  })

  test('tokenVisible covers stats section titles', () => {
    const shown = 'Attack 120 Defense 80'
    expect(tokenVisible('Attack', shown, 'Stats')).toBe(true)
    expect(tokenVisible('Defense', shown, 'Socket Stats')).toBe(true)
  })

  test('tokenVisible respects empty and punctuation-only tokens', () => {
    expect(tokenVisible('', 'anything', 'Sold By')).toBe(true)
    expect(tokenVisible(',', 'anything', 'Sold By')).toBe(true)
  })
})