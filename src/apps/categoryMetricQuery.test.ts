import { describe, expect, test } from 'vitest'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import type { ItemQuery } from '../atoms/catalogQuery.ts'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  defaultBestInSlotMetricKey,
  isMetricValidForCategory,
  mergeCategoryMetricPatch,
  metricCountForCategory,
  metricsAvailableForCategory,
  primaryMetricKeyForCategory,
  resolveEffectiveCatalogQuery,
} from '../molecules/catalog/categoryMetricQuery.ts'

const metrics: MetricDefinition[] = [
  {
    key: 'attack',
    label: 'Attack',
    unit: 'flat',
    group: 'combat',
    higherIsBetter: true,
    itemCount: 800,
  },
  {
    key: 'health',
    label: 'Health',
    unit: 'flat',
    group: 'combat',
    higherIsBetter: true,
    itemCount: 83,
  },
  {
    key: 'defense',
    label: 'Defense',
    unit: 'flat',
    group: 'combat',
    higherIsBetter: true,
    itemCount: 50,
  },
]

const counts = {
  weapons: { attack: 500, defense: 10 },
  mounts: { health: 83, attack: 79, movementSpeed: 83 },
  consumables: {},
}

describe('category-scoped metric query helpers', () => {
  test('excludes metrics with zero items in the selected category', () => {
    const weaponMetrics = metricsAvailableForCategory(metrics, counts, 'weapons')
    expect(weaponMetrics.map((metric) => metric.key).sort()).toEqual(['attack', 'defense'])
    expect(weaponMetrics.some((metric) => metric.key === 'health')).toBe(false)
  })

  test('prefers health as the primary mount metric', () => {
    expect(primaryMetricKeyForCategory(metrics, counts, 'mounts')).toBe('health')
  })

  test('switches to a valid metric when the category changes', () => {
    const current: ItemQuery = {
      ...DEFAULT_QUERY,
      category: 'weapons',
      metricKey: 'attack',
      sortKey: 'attack',
      bestInSlot: true,
    }
    const patch = mergeCategoryMetricPatch(
      { ...current, metricKey: 'defense', sortKey: 'defense' },
      { category: 'consumables' },
      metrics,
      { ...counts, consumables: {} },
    )
    expect(patch.metricKey).toBe('')
    expect(patch.sortKey).toBe('name')
  })

  test('suspends best-in-slot when the category has no sortable metrics', () => {
    const query: ItemQuery = {
      ...DEFAULT_QUERY,
      category: 'consumables',
      bestInSlot: true,
      metricKey: 'attack',
    }
    const effective = resolveEffectiveCatalogQuery(query, metrics, counts)
    expect(effective.bestInSlotSuspended).toBe(true)
    expect(effective.query.bestInSlot).toBe(false)
  })

  test('defaultBestInSlotMetricKey falls back to configured default', () => {
    expect(metricCountForCategory(counts, 'all', 'attack')).toBe(0)
    expect(isMetricValidForCategory('attack', counts, 'all', metrics)).toBe(true)
    expect(isMetricValidForCategory('missing', counts, 'weapons', metrics)).toBe(false)
    expect(defaultBestInSlotMetricKey(metrics, counts, 'consumables')).toBeTruthy()
  })

  test('mergeCategoryMetricPatch is a no-op when category is unchanged', () => {
    const patch = mergeCategoryMetricPatch(
      { ...DEFAULT_QUERY, category: 'weapons', metricKey: 'attack' },
      { rarity: 'Rare' },
      metrics,
      counts,
    )
    expect(patch).toEqual({ rarity: 'Rare' })
  })

  test('keeps best-in-slot when the category and metric are valid', () => {
    const query: ItemQuery = {
      ...DEFAULT_QUERY,
      category: 'mounts',
      bestInSlot: true,
      metricKey: 'health',
      sortKey: 'health',
    }
    const effective = resolveEffectiveCatalogQuery(query, metrics, counts)
    expect(effective.bestInSlotSuspended).toBe(false)
    expect(effective.query.bestInSlot).toBe(true)
  })
})