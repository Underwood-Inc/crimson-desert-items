import { describe, expect, test } from 'vitest'
import { priceDisplayFromCopper } from '../molecules/catalog/currency.ts'
import {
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
})