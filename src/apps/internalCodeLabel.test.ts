import { describe, expect, test } from 'vitest'
import {
  acquisitionStatusLabel,
  effectCategoryLabel,
  formatEffectLine,
  resolvedSectionTitle,
  storeSellerLabel,
  textHasNoRawInternalCode,
} from '../molecules/catalog/internalCodeLabel.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { filterSelects } from '../molecules/catalog/catalogCopy.ts'

describe('internal code labels', () => {
  test('maps known effect and acquisition codes', () => {
    expect(effectCategoryLabel('progression_economy')).toBe('Progression economy')
    expect(effectCategoryLabel('gathering_crafting')).toBe('Gathering & crafting')
    expect(acquisitionStatusLabel('specific_source')).toBe('Specific source')
    expect(acquisitionStatusLabel('generic_taming_only')).toBe('Generic taming only')
  })

  test('formatEffectLine uses readable category', () => {
    expect(formatEffectLine('Silver acquired increased by 30%', 'progression_economy')).toBe(
      'Silver acquired increased by 30% (Progression economy)',
    )
    expect(textHasNoRawInternalCode(formatEffectLine('x', 'progression_economy'))).toBe(true)
    expect(formatEffectLine('Ancient Wrath (Skill)', 'skill')).toBe('Ancient Wrath (Skill)')
  })

  test('store seller ids become readable shop names', () => {
    expect(storeSellerLabel('Store_Ceramic_Artwork')).toBe('Ceramic Artwork')
    expect(storeSellerLabel('Store_Kinetic_Artwork')).toBe('Kinetic Artwork')
    expect(storeSellerLabel('Store_Dem_12_Owner')).toBe('Dem 12 Owner')
  })

  test('mount catalog_1 sections resolve to Stats heading', () => {
    const title = resolvedSectionTitle({
      collection: 'catalog_1',
      title: '',
      lines: [],
      lineTokens: ['Health', '200', 'Stamina', '200'],
      tables: [],
      links: [],
    })
    expect(title).toBe(CATALOG_COPY.stats)
    expect(textHasNoRawInternalCode(title)).toBe(true)
  })

  test('acquisition filter option labels contain no raw codes', () => {
    for (const option of filterSelects({ categories: [], subcategories: [] }).acquisitionStatus) {
      expect(textHasNoRawInternalCode(option.label)).toBe(true)
    }
  })
})