import { describe, expect, test } from 'vitest'
import { CATALOG_COPY, emptyResultsExplanation } from '../molecules/catalog/catalogCopy.ts'
import { acquisitionLines, withUnconfirmedSpot } from '../molecules/catalog/acquisitionText.ts'
import { rarityClass } from '../molecules/catalog/rarityClass.ts'
import {
  buildResultSummary,
  buildResultSummaryHeadline,
  summarizeGroups,
} from '../molecules/catalog/queryItems.ts'
import type { ListItem } from '../atoms/catalogList.ts'

describe('acquisition display text', () => {
  test('marks a generic treasure chest find as unconfirmed', () => {
    expect(
      acquisitionLines({
        type: 'world_location',
        summary: 'Found at Treasure Chest.',
        locations: ['Treasure Chest'],
      }),
    ).toEqual(['Found at Treasure Chest. The exact spot is unconfirmed.'])
  })

  test('keeps a source location that already names coordinates', () => {
    expect(withUnconfirmedSpot('Found at 12.5, 40.25.')).toBe('Found at 12.5, 40.25.')
  })

  test('pairs vendor acquisition tokens as seller at shop', () => {
    expect(
      acquisitionLines({
        type: 'vendor',
        summary: 'Sold by Leore, Del Equipment.',
        vendors: ['Leore', 'Del Equipment'],
      }),
    ).toEqual(['Sold by Leore at Delesyia Equipment Shop.'])
  })
})

describe('rarity class', () => {
  test('maps stored rarities to the existing rarity classes and leaves blank rarity unrated', () => {
    expect(rarityClass('Common')).toBe('rarity-common')
    expect(rarityClass('Uncommon')).toBe('rarity-uncommon')
    expect(rarityClass('Rare')).toBe('rarity-rare')
    expect(rarityClass('Epic')).toBe('rarity-epic')
    expect(rarityClass('Legendary')).toBe('rarity-legendary')
    expect(rarityClass(null)).toBe('rarity-none')
    expect(rarityClass('')).toBe('rarity-none')
  })
})

describe('empty results copy', () => {
  test('explains a search miss separately from a filter miss', () => {
    expect(emptyResultsExplanation('zzzz-no-such-item')).toBe(CATALOG_COPY.emptySearchExplanation)
    expect(emptyResultsExplanation('')).toBe(CATALOG_COPY.emptyFilterExplanation)
  })
})

describe('result summaries and grouping', () => {
  test('builds a compact headline for narrowed best-in-slot results', () => {
    expect(
      buildResultSummaryHeadline({
        catalogCount: 7882,
        matchedFilters: 2287,
        listed: 191,
        withMetric: 191,
        metricLabel: 'Attack',
        valueSourceLabel: 'max refined',
        bestInSlot: true,
        groupBySlot: true,
        slotGroupCount: 2,
      }),
    ).toBe('Filter summary · 191 of 2,287 shown')
  })

  test('builds a compact headline for search and filter narrowing', () => {
    expect(
      buildResultSummaryHeadline({
        catalogCount: 7882,
        matchedFilters: 8,
        listed: 8,
        withMetric: 0,
        metricLabel: null,
        valueSourceLabel: 'max refined',
        bestInSlot: false,
        groupBySlot: false,
        slotGroupCount: 0,
      }),
    ).toBe('Filter summary · 8 of 7,882 shown')
  })

  test('uses a generic headline when the full catalog is listed', () => {
    expect(
      buildResultSummaryHeadline({
        catalogCount: 7882,
        matchedFilters: 7882,
        listed: 7882,
        withMetric: 7882,
        metricLabel: 'Attack',
        valueSourceLabel: 'max refined',
        bestInSlot: true,
        groupBySlot: false,
        slotGroupCount: 0,
      }),
    ).toBe('Filter summary')
  })

  test('explains the Stamina Siphon best-in-slot counts', () => {
    const lines = buildResultSummary({
      catalogCount: 7882,
      matchedFilters: 7882,
      listed: 4,
      withMetric: 4,
      metricLabel: 'Stamina Siphon',
      valueSourceLabel: 'max refined',
      bestInSlot: true,
      bestInSlotSuspended: false,
      groupBySlot: true,
      slotGroupCount: 3,
    })
    expect(lines.join(' ')).toContain('4 of those items have Stamina Siphon')
    expect(lines.join(' ')).toContain('7,878 items were excluded')
    expect(lines.join(' ')).toContain('3 slot groups')
    expect(lines.join(' ')).not.toMatch(/Showing /)
  })

  test('does not repeat the result count in contextual summaries', () => {
    expect(
      buildResultSummary({
        catalogCount: 7882,
        matchedFilters: 7882,
        listed: 7882,
        withMetric: 0,
        metricLabel: null,
        valueSourceLabel: 'max refined',
        bestInSlot: false,
        bestInSlotSuspended: false,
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
      bestInSlotSuspended: false,
      groupBySlot: false,
      slotGroupCount: 0,
    })
    expect(filtered.join(' ')).toContain('8 items match the current search and filters')
    expect(filtered.join(' ')).not.toMatch(/Showing /)
  })

  test('uses singular copy for one-item filter matches', () => {
    const lines = buildResultSummary({
      catalogCount: 100,
      matchedFilters: 3,
      listed: 1,
      withMetric: 1,
      metricLabel: 'Attack',
      valueSourceLabel: 'max refined',
      bestInSlot: true,
      bestInSlotSuspended: false,
      groupBySlot: true,
      slotGroupCount: 1,
    })
    expect(lines.join(' ')).toContain('3 items match')
    expect(lines.join(' ')).toContain('2 items were excluded')
    expect(lines.join(' ')).toContain('1 slot group')
  })

  test('does not repeat the empty-state message in the result summary', () => {
    expect(
      buildResultSummary({
        catalogCount: 7882,
        matchedFilters: 0,
        listed: 0,
        withMetric: 0,
        metricLabel: null,
        valueSourceLabel: 'max refined',
        bestInSlot: false,
        bestInSlotSuspended: false,
        groupBySlot: false,
        slotGroupCount: 0,
      }),
    ).toEqual([])
  })

  test('rolls category groups up with rarity counts', () => {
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
