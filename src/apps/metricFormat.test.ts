import { describe, expect, test } from 'vitest'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import type { MetricValue } from '../atoms/metricValue.ts'
import { formatMetricRange, formatMetricValue, trimNumber } from '../molecules/catalog/metricFormat.ts'

describe('metricFormat', () => {
  test('formats units for display', () => {
    expect(formatMetricValue(1, 'boolean')).toBe('Yes')
    expect(formatMetricValue(0, 'boolean')).toBe('No')
    expect(formatMetricValue(12.5, 'percent')).toBe('12.5%')
    expect(formatMetricValue(3, 'level')).toBe('Lv 3')
    expect(formatMetricValue(2.25, 'per_sec')).toBe('2.25/s')
    expect(formatMetricValue(1510, 'silver')).toContain('15')
    expect(formatMetricValue(1234, 'flat')).toBe('1,234')
  })

  test('trimNumber drops trailing zeros and keeps integers formatted', () => {
    expect(trimNumber(10)).toBe('10')
    expect(trimNumber(1.5)).toBe('1.5')
    expect(trimNumber(1.5001)).toBe('1.5001')
  })

  test('formatMetricRange collapses equal base and max', () => {
    const metric: MetricValue = { base: 5, max: 5 }
    const definition: MetricDefinition = {
      key: 'attack',
      label: 'Attack',
      unit: 'flat',
      group: 'combat',
      higherIsBetter: true,
      itemCount: 10,
    }
    expect(formatMetricRange(metric, definition)).toBe('5')
    expect(
      formatMetricRange({ base: 1, max: 3 }, undefined),
    ).toBe('1 → 3')
  })
})