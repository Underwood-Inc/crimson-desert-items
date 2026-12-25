import { describe, expect, test } from 'vitest'
import {
  isMountCombatStatSection,
  parseMountCombatSectionMetrics,
} from '../molecules/catalog/mountPetSectionMetrics.ts'

const goldenSharkTokens = [
  'Golden Shark',
  'Elite',
  'Animal',
  'Wild',
  'Battle',
  'Stats',
  'Combat',
  'Health',
  '200',
  'Stamina',
  '200',
  'Attack',
  '100',
  'Mobility',
  'Movement Speed',
  '1',
  'Acceleration',
  '1',
  'Handling',
  '1',
  'Jump Power',
  '1',
]

describe('mount combat section metric extraction', () => {
  test('detects the mount stat block and maps labels to metric keys', () => {
    expect(isMountCombatStatSection(goldenSharkTokens)).toBe(true)
    expect(parseMountCombatSectionMetrics(goldenSharkTokens)).toEqual({
      health: 200,
      stamina: 200,
      attack: 100,
      movementSpeed: 1,
      acceleration: 1,
      handling: 1,
      jumpPower: 1,
    })
  })

  test('ignores unrelated catalog sections', () => {
    expect(isMountCombatStatSection(['Buy', '100', 'Sell', '50'])).toBe(false)
    expect(parseMountCombatSectionMetrics(['Health', 'story', 'Stamina', '10'])).toEqual({})
  })
})