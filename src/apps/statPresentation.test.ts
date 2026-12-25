import { describe, expect, test } from 'vitest'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import {
  buildPresentedValue,
  chipLooksLikeNumericStat,
  parseScalingStatText,
  presentCatalogMetrics,
  presentCompareMetricBoard,
  presentStatChips,
} from '../molecules/item/statPresentation.ts'

const metricsByKey = new Map<string, MetricDefinition>([
  ['attack', { key: 'attack', label: 'Attack', unit: 'flat', group: 'combat', higherIsBetter: true, itemCount: 1 }],
  ['defense', { key: 'defense', label: 'Defense', unit: 'flat', group: 'defense', higherIsBetter: true, itemCount: 1 }],
  ['movementSpeed', { key: 'movementSpeed', label: 'Movement Speed', unit: 'flat', group: 'mobility', higherIsBetter: true, itemCount: 1 }],
])

describe('statPresentation', () => {
  test('parseScalingStatText splits arrow ranges', () => {
    expect(parseScalingStatText('6 → 18')).toEqual({
      baseText: '6',
      maxText: '18',
      baseNumeric: 6,
      maxNumeric: 18,
    })
  })

  test('buildPresentedValue uses single display when base equals max', () => {
    const value = buildPresentedValue(200, 200, 'flat')
    expect(value.display).toBe('single')
    expect(value.singleText).toBe('200')
    expect(value.deltaText).toBeNull()
  })

  test('buildPresentedValue formats range, delta, and fill ratio', () => {
    const value = buildPresentedValue(11, 35, 'flat')
    expect(value.display).toBe('range')
    expect(value.baseText).toBe('11')
    expect(value.maxText).toBe('35')
    expect(value.deltaText).toBe('+24')
    expect(value.fillRatio).toBeCloseTo(11 / 35)
  })

  test('presentCatalogMetrics groups combat and defense and hides headers for one group', () => {
    const groups = presentCatalogMetrics({
      metrics: { attack: { base: 10, max: 30 } },
      metricsByKey,
    })
    expect(groups).toHaveLength(1)
    expect(groups[0]?.label).toBeNull()
    expect(groups[0]?.rows[0]?.isPrimary).toBe(true)
  })

  test('presentCatalogMetrics shows group headers when multiple groups exist', () => {
    const groups = presentCatalogMetrics({
      metrics: {
        attack: { base: 10, max: 30 },
        defense: { base: 5, max: 20 },
      },
      metricsByKey,
    })
    expect(groups.length).toBeGreaterThan(1)
    expect(groups.some((group) => group.label != null)).toBe(true)
  })

  test('presentStatChips skips price-like chips', () => {
    expect(
      chipLooksLikeNumericStat({ label: 'Sell', value: '1200', valueKind: 'price' }),
    ).toBe(false)
    const groups = presentStatChips([
      { label: 'Health', value: '200', valueKind: 'text' },
      { label: 'Attack', value: '6 → 18' },
    ])
    const rows = groups.flatMap((group) => group.rows)
    expect(rows).toHaveLength(2)
    expect(rows.find((row) => row.label === 'Attack')?.value.display).toBe('range')
  })

  test('presentCompareMetricBoard keeps per-item cells aligned to item ids', () => {
    const groups = presentCompareMetricBoard(
      [
        { itemId: 'a', metrics: { attack: { base: 10, max: 30 } } },
        { itemId: 'b', metrics: { attack: { base: 12, max: 34 } } },
      ],
      metricsByKey,
    )
    const row = groups[0]?.rows[0]
    expect(row?.cells).toHaveLength(2)
    expect(row?.cells[0]?.itemId).toBe('a')
    expect(row?.cells[1]?.value.maxText).toBe('34')
  })
})