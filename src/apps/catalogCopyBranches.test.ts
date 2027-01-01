import { describe, expect, test } from 'vitest'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import {
  abyssUsableOnMetaLine,
  CATALOG_COPY,
  emptyResultsExplanation,
  filterSelects,
  formatAbyssUsableOnDisplay,
  metricMenuOptions,
  sortSelectOptions,
  tableColumns,
} from '../molecules/catalog/catalogCopy.ts'

const metrics: MetricDefinition[] = [
  {
    key: 'attack',
    label: 'Attack',
    unit: 'flat',
    group: 'combat',
    higherIsBetter: true,
    itemCount: 100,
  },
]

describe('catalogCopy branches', () => {
  test('empty results explanation respects trimmed search', () => {
    expect(emptyResultsExplanation('  ')).toBe(CATALOG_COPY.emptyFilterExplanation)
    expect(emptyResultsExplanation('axe')).toBe(CATALOG_COPY.emptySearchExplanation)
  })

  test('abyss usable-on helpers handle empty and populated lists', () => {
    expect(formatAbyssUsableOnDisplay(null)).toBe(CATALOG_COPY.emptyValue)
    expect(formatAbyssUsableOnDisplay(['Gear', 'Accessory'])).toBe('Gear, Accessory')
    expect(abyssUsableOnMetaLine([])).toBeNull()
    expect(abyssUsableOnMetaLine(['Gear'])).toContain('Gear')
  })

  test('tableColumns switches layouts for acquisition and usable-on tables', () => {
    const defaultCols = tableColumns('attack', 'Attack')
    expect(defaultCols.some((col) => col.key === 'slot')).toBe(true)
    const acquisitionCols = tableColumns('attack', 'Attack', true)
    expect(acquisitionCols.map((col) => col.key)).toEqual([
      'name',
      'acquisitionStatus',
      'locationText',
      'acquisitionText',
      'tamingMethod',
    ])
    const usableCols = tableColumns('attack', 'Attack', false, true)
    expect(usableCols.map((col) => col.key)).toEqual([
      'name',
      'usableOn',
      'rarity',
      'attack',
      'flags',
    ])
  })

  test('filter and metric select options include expected entries', () => {
    const filters = filterSelects({
      categories: ['weapons'],
      subcategories: ['Sword'],
      metrics,
      characters: ['Kliff'],
      categoryImageUrl: () => null,
    })
    expect(filters.category.some((entry) => entry.value === 'weapons')).toBe(true)
    expect(filters.subcategory.length).toBeGreaterThan(1)
    expect(metricMenuOptions(metrics)[0]?.value).toBe('')
    expect(sortSelectOptions(metrics).some((entry) => entry.value === 'attack')).toBe(true)
  })
})