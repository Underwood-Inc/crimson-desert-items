import { describe, expect, test } from 'vitest'
import { priceDisplayFromCopper } from '../molecules/catalog/currency.ts'
import {
  formatSkillCooldownStored,
  formatUserFacingCopy,
  humanizeMerchantStoreName,
  humanizeStoredStatLabel,
  peelMerchantStoreRequirement,
  presentationCopyHasQualityIssue,
} from '../molecules/catalog/presentationCopy.ts'
import { formatMetricValue } from '../molecules/catalog/metricFormat.ts'

describe('presentationCopy', () => {
  test('humanizes ship refinement stat keys', () => {
    expect(humanizeStoredStatLabel('MoveSpeedLevel_Ship')).toBe('Movement Speed Level')
    expect(humanizeStoredStatLabel('RotationLevel_Ship')).toBe('Rotation Level')
    expect(humanizeStoredStatLabel('AccLevel_Ship')).toBe('Acceleration Level')
  })

  test('peels obtain merchant store requirements', () => {
    expect(peelMerchantStoreRequirement('Camp QuartermasterKnowledge required')).toEqual({
      shop: 'Camp Quartermaster',
      requirement: 'Knowledge required',
    })
    expect(humanizeMerchantStoreName('ShopDemeniss')).toContain('Demeniss')
  })

  test('keeps thousands commas in non-price stat copy', () => {
    expect(formatUserFacingCopy('Attack: 99,999')).toBe('Attack: 99,999')
    expect(formatUserFacingCopy('x1,300 Camp Funds')).toBe('x1,300 Camp Funds')
    expect(formatMetricValue(99999, 'flat')).toBe('99,999')
    expect(presentationCopyHasQualityIssue('Attack: 99,999')).toBe(false)
  })

  test('coin price amounts omit thousands commas', () => {
    expect(priceDisplayFromCopper(151_000).amountText).toBe('1510')
    expect(priceDisplayFromCopper(151_000).amountText).not.toContain(',')
  })

  test('humanizes skill phrases', () => {
    const line = formatUserFacingCopy('Item Skill AbyssGear PhantomStab LV1')
    expect(line).toContain('Abyss Gear')
    expect(line).toContain('Phantom Stab')
    expect(presentationCopyHasQualityIssue(line)).toBe(false)
  })

  test('formats stored skill cooldown triples as seconds', () => {
    expect(formatSkillCooldownStored('0,0,0s')).toBe('0 s')
    expect(formatSkillCooldownStored('5000,5000,5000s')).toBe('5 s')
    expect(formatSkillCooldownStored('1800000,1800000,1800000s')).toBe('1,800 s')
    expect(presentationCopyHasQualityIssue('5000,5000,5000s')).toBe(true)
  })
})