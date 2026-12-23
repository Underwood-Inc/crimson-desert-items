import { describe, expect, it } from 'vitest'
import { CATALOG_COPY, emptyResultsExplanation } from './catalogCopy.ts'
import { acquisitionLines, withUnconfirmedSpot } from './format.ts'
import { buildResultSummary, summarizeGroups } from './queryItems.ts'
import type { ListItem } from './types.ts'

describe('acquisition display text', () => {
  it('marks a generic treasure chest find as unconfirmed', () => {
    expect(
      acquisitionLines({
        type: 'world_location',
        summary: 'Found at Treasure Chest.',
        locations: ['Treasure Chest'],
      }),
    ).toEqual(['Found at Treasure Chest. The exact spot is unconfirmed.'])
  })

  it('keeps a source location that already names coordinates', () => {
    expect(withUnconfirmedSpot('Found at 12.5, 40.25.')).toBe('Found at 12.5, 40.25.')
  })
})

describe('empty results copy', () => {
  it('explains a search miss separately from a filter miss', () => {
    expect(emptyResultsExplanation('zzzz-no-such-item')).toBe(CATALOG_COPY.emptySearchExplanation)
    expect(emptyResultsExplanation('')).toBe(CATALOG_COPY.emptyFilterExplanation)
  })
})

describe('result summaries and grouping', () => {
  it('explains the Stamina Siphon best-in-slot counts', () => {
    const lines = buildResultSummary({
      catalogCount: 7882,
      matchedFilters: 7882,
      listed: 4,
      withMetric: 4,
      metricLabel: 'Stamina Siphon',
      valueSourceLabel: 'max refined',
      bestInSlot: true,
      groupBySlot: true,
      slotGroupCount: 3,
    })
    expect(lines.join(' ')).toContain('4 of those items have Stamina Siphon')
    expect(lines.join(' ')).toContain('7,878 items were excluded')
    expect(lines.join(' ')).toContain('3 slot groups')
    expect(lines.join(' ')).not.toMatch(/Showing /)
  })

  it('does not repeat the result count in contextual summaries', () => {
    expect(
      buildResultSummary({
        catalogCount: 7882,
        matchedFilters: 7882,
        listed: 7882,
        withMetric: 0,
        metricLabel: null,
        valueSourceLabel: 'max refined',
        bestInSlot: false,
        groupBySlot: false,
        slotGroupCount: 0,
      }),
    ).toEqual([])

    const filtered = buildResultSummary({
      catalogCount: 7882,
      matchedFilters: 8,
      listed: 8,
      withMetric: 0,
      metricLabel: null,
      valueSourceLabel: 'max refined',
      bestInSlot: false,
      groupBySlot: false,
      slotGroupCount: 0,
    })
    expect(filtered.join(' ')).toContain('8 items match the current search and filters')
    expect(filtered.join(' ')).not.toMatch(/Showing /)
  })

  it('does not repeat the empty-state message in the result summary', () => {
    expect(
      buildResultSummary({
        catalogCount: 7882,
        matchedFilters: 0,
        listed: 0,
        withMetric: 0,
        metricLabel: null,
        valueSourceLabel: 'max refined',
        bestInSlot: false,
        groupBySlot: false,
        slotGroupCount: 0,
      }),
    ).toEqual([])
  })

  it('rolls category groups up with rarity counts', () => {
    const items = [
      {
        category: 'weapons',
        categoryLabel: 'Weapons',
        subcategory: 'Sword',
        tier: 'T1',
        rarity: 'Rare',
      },
      {
        category: 'weapons',
        categoryLabel: 'Weapons',
        subcategory: 'Sword',
        tier: 'T1',
        rarity: null,
      },
    ] as ListItem[]
    expect(summarizeGroups(items, 'category')).toEqual([
      {
        key: 'weapons',
        label: 'Weapons',
        count: 2,
        rarities: [{ rarity: 'Rare', count: 1 }],
        unrated: 1,
      },
    ])
  })
})
