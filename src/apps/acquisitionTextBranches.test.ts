import { describe, expect, test } from 'vitest'
import {
  acquisitionLines,
  stripCommentary,
  withUnconfirmedSpot,
} from '../molecules/catalog/acquisitionText.ts'

describe('acquisitionText branches', () => {
  test('strips repetitive commentary from vendor text', () => {
    const noisy =
      'Sold by vendor, shops list it here only after you have found it yourself in the world.'
    expect(stripCommentary(noisy)).not.toContain('shops list it here only')
  })

  test('withUnconfirmedSpot preserves coordinates and adds disclaimer', () => {
    expect(withUnconfirmedSpot('')).toContain('unconfirmed')
    expect(withUnconfirmedSpot('Found at 1, 2.')).toBe('Found at 1, 2.')
    expect(withUnconfirmedSpot('Treasure Chest')).toContain('unconfirmed')
  })

  test('covers crafting, drop, quest, and world location shapes', () => {
    expect(
      acquisitionLines({
        type: 'crafting',
        materials: [{ name: 'Ore', quantity: 2 }],
        station: 'Campfire',
        blueprint: 'Plan A',
      })[0],
    ).toContain('Crafted')

    expect(
      acquisitionLines({
        type: 'drop',
        enemies: [{ enemy: 'Wolf', rate: '5%' }, { enemy: '· 2 places', rate: '' }],
      }).length,
    ).toBeGreaterThan(0)

    expect(acquisitionLines({ type: 'quest', quests: [] })).toEqual(['Quest reward.'])
    expect(acquisitionLines({ type: 'quest', quests: ['Main'] })[0]).toContain('Main')

    expect(
      acquisitionLines({
        type: 'world_location',
        summary: 'Found in the woods.',
        locations: ['North woods'],
      })[0],
    ).toContain('woods')

    expect(acquisitionLines({ type: 'vendor', vendors: ['12.5'] })).toEqual(['Sold by a vendor.'])
    expect(
      acquisitionLines({
        type: 'vendor',
        vendors: ['Leore', 'Delesyia Equipment Shop'],
      })[0],
    ).toContain('Leore')
  })
})