import { describe, expect, test } from 'vitest'
import {
  catalogTableLayoutKey,
  catalogTableResizeSpecs,
  compareTableLayoutKey,
  compareTableSpecs,
  craftIngredientTableSpecs,
  craftProfitLayoutKey,
  craftProfitTableSpecs,
  detailMetricTableSpecs,
} from '../molecules/ui/tableColumnPresets.ts'

describe('tableColumnPresets', () => {
  test('catalogTableResizeSpecs covers acquisition, usable-on, and standard grids', () => {
    const acquisition = catalogTableResizeSpecs({
      metricKey: 'attack',
      metricLabel: 'Attack',
      showAcquisition: true,
      showUsableOn: false,
      narrowViewport: true,
    })
    expect(acquisition.some((col) => col.id === 'acquisitionText')).toBe(true)

    const usableWide = catalogTableResizeSpecs({
      metricKey: 'attack',
      metricLabel: 'Attack',
      showAcquisition: false,
      showUsableOn: true,
      narrowViewport: false,
    })
    expect(usableWide.some((col) => col.id === 'usableOn')).toBe(true)

    const standard = catalogTableResizeSpecs({
      metricKey: 'health',
      metricLabel: 'Health',
      showAcquisition: false,
      showUsableOn: false,
      narrowViewport: false,
    })
    expect(standard.map((col) => col.id)).toContain('category')
  })

  test('layout keys distinguish viewport and table modes', () => {
    expect(
      catalogTableLayoutKey({
        showAcquisition: true,
        showUsableOn: false,
        narrowViewport: false,
      }),
    ).toBe('acquisition-wide')
    expect(
      catalogTableLayoutKey({
        showAcquisition: false,
        showUsableOn: true,
        narrowViewport: true,
      }),
    ).toBe('usable-on-narrow')
    expect(craftProfitLayoutKey(true)).toBe('narrow')
  })

  test('compare, detail, and craft tables build resize specs', () => {
    expect(compareTableSpecs(['a', 'b'], 'Metric').length).toBe(3)
    const twoItem = compareTableSpecs(['a', 'b'], 'Metric')
    expect(twoItem[0]?.defaultWidthPx).toBe(132)
    expect(twoItem[0]!.defaultWidthPx).toBeLessThan(compareTableSpecs(['a', 'b', 'c'], 'Metric')[0]!.defaultWidthPx)
    expect(compareTableSpecs(['a', 'b'], 'Metric', { narrowViewport: true })[0]!.defaultWidthPx).toBe(84)
    expect(compareTableSpecs(['a', 'b', 'c'], 'Metric', { narrowViewport: true })[0]!.defaultWidthPx).toBe(96)
    expect(compareTableLayoutKey(2, true)).toBe('cols-2-narrow')
    expect(compareTableLayoutKey(3, false)).toBe('cols-3')
    expect(detailMetricTableSpecs(['Level', 'Attack']).length).toBe(2)
    expect(craftIngredientTableSpecs(['Material', 'Qty', 'Alt']).length).toBe(3)
    expect(craftProfitTableSpecs(false).some((col) => col.id === 'profit')).toBe(true)
  })
})