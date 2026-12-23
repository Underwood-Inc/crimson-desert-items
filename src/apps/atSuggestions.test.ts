import { describe, expect, test } from 'vitest'
import { buildAtFacets, suggestAtFacets } from '../molecules/search/atSuggestions.ts'

const facets = buildAtFacets({
  categories: ['weapons', 'armor', 'mount_gear'],
  subcategories: ['Chest Armor', 'Sword'],
  metrics: [
    {
      key: 'attack',
      label: 'Attack',
      unit: 'flat',
      group: 'offense',
      higherIsBetter: true,
      itemCount: 1,
    },
    {
      key: 'criticalRate',
      label: 'Critical Rate',
      unit: 'percent',
      group: 'offense',
      higherIsBetter: true,
      itemCount: 1,
    },
  ],
  rarities: ['Legendary'],
  tiers: ['T5'],
  characters: ['Kliff'],
})

describe('suggestAtFacets', () => {
  test('suggests categories and metrics as the user types after @', () => {
    expect(suggestAtFacets(facets, 'we').map((entry) => entry.insertText)).toEqual(['@weapons'])
    expect(suggestAtFacets(facets, 'crit').map((entry) => entry.label)).toContain('Critical Rate')
    expect(suggestAtFacets(facets, 'chest')[0]?.insertText).toBe('@"Chest Armor"')
    expect(suggestAtFacets(facets, 'leg').some((entry) => entry.detail === 'Rarity')).toBe(true)
    expect(suggestAtFacets(facets, 't5').some((entry) => entry.detail === 'Tier')).toBe(true)
    expect(suggestAtFacets(facets, 'kl').some((entry) => entry.detail === 'Character')).toBe(true)
  })
})
