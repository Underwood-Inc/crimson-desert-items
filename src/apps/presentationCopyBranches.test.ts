import { describe, expect, test } from 'vitest'
import {
  effectLineHasDuplicateCategorySuffix,
  formatIntegerForDisplay,
  formatUserFacingCopy,
  humanizeCraftStationLabel,
  humanizeMerchantStoreName,
  humanizeSkillCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
  humanizeVendorSellerToken,
  looksLikeInternalMetricKey,
  peelMerchantStoreRequirement,
  presentationCopyHasQualityIssue,
  splitCamelCaseWords,
} from '../molecules/catalog/presentationCopy.ts'

describe('presentationCopy branches', () => {
  test('formats integers and camel-case tokens for display', () => {
    expect(formatIntegerForDisplay(7882)).toBe('7,882')
    expect(splitCamelCaseWords('movementSpeed').toLowerCase()).toContain('movement')
    expect(looksLikeInternalMetricKey('staminaSiphon')).toBe(true)
    expect(looksLikeInternalMetricKey('Attack')).toBe(false)
  })

  test('humanizes vendors, stations, and merchant store names', () => {
    expect(humanizeVendorSellerToken('TradeManager')).toContain('Trade Manager')
    expect(humanizeVendorDisplayToken('DemenissEquipmentShop')).toContain('Demeniss')
    expect(humanizeCraftStationLabel('CampfireFryingPan')).toContain('Frying')
    expect(humanizeMerchantStoreName('ShopDemeniss')).toContain('Demeniss')
    expect(peelMerchantStoreRequirement('Camp QuartermasterKnowledge required').requirement).toBeTruthy()
  })

  test('formats skill copy and quality heuristics', () => {
    expect(humanizeSkillCopy('Item Skill AbyssGear PhantomStab LV1')).toContain('Phantom Stab')
    expect(formatUserFacingCopy('Attack +12%')).toContain('Attack')
    expect(effectLineHasDuplicateCategorySuffix('Ancient Wrath (Skill) (Skill)')).toBe(true)
    expect(presentationCopyHasQualityIssue('5000,5000,5000s')).toBe(true)
    expect(humanizeStoredStatLabel('MoveSpeedLevel_Ship')).toContain('Movement')
  })
})