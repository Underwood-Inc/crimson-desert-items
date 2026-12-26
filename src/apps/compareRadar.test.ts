import { describe, expect, test } from 'vitest'
import { buildRadarComparison } from '../molecules/catalog/compareRadar.ts'
import type { ItemRecord } from '../atoms/itemRecord.ts'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'

function item(id: string, name: string, metrics: ItemRecord['metrics']): ItemRecord {
  return {
    id,
    name,
    category: 'weapons',
    subcategory: 'Sword',
    rarity: 'Rare',
    tier: 'T5',
    usableBy: [],
    summary: '',
    description: '',
    descriptions: [],
    icon: null,
    metrics,
    effects: [],
    abyssGear: null,
    usableOn: null,
    refinement: [],
    acquisition: [],
    buyPrice: null,
    sellPrice: null,
    sourceLabel: null,
    variantOf: null,
    sections: [],
    walkthroughs: [],
    mapPoints: [],
    vendorLines: [],
    questLines: [],
    craftingAlternatives: [],
    refinementAlternatives: [],
    petMountAcquisition: null,
    flags: {
      isDlc: false,
      isQuestReward: false,
      cannotSell: false,
      destroyedOnBreak: false,
      hasDlcChip: false,
      isNewInDlc: false,
    },
  }
}

const metrics = new Map<string, MetricDefinition>([
  ['attack', { key: 'attack', label: 'Attack', unit: 'flat', group: 'combat', higherIsBetter: true, itemCount: 3 }],
  ['defense', { key: 'defense', label: 'Defense', unit: 'flat', group: 'combat', higherIsBetter: true, itemCount: 3 }],
  ['price', { key: 'price', label: 'Price', unit: 'silver', group: 'economy', higherIsBetter: false, itemCount: 3 }],
])

describe('buildRadarComparison', () => {
  test('scales each shared metric to that metric’s highest stored database value', () => {
    const model = buildRadarComparison(
      [
        item('a', 'Sword A', { attack: { base: 10, max: 30 }, defense: { base: 1, max: 2 }, price: { base: 10, max: 20 } }),
        item('b', 'Sword B', { attack: { base: 12, max: 34 }, defense: { base: 1, max: 3 }, price: { base: 10, max: 28 } }),
      ],
      metrics,
      {
        attack: { max: 64 },
        defense: { max: 120 },
        price: { max: 905934 },
      },
    )
    expect(model.axes.map((axis) => axis.key)).toEqual(['attack', 'defense', 'price'])
    expect(model.axes.find((axis) => axis.key === 'attack')?.max).toBe(64)
    expect(model.axes.find((axis) => axis.key === 'defense')?.max).toBe(120)
    expect(model.axes.find((axis) => axis.key === 'price')?.max).toBe(905934)
    expect(model.series).toHaveLength(2)
  })

  test('omits a shared metric that has no positive stored maximum', () => {
    const model = buildRadarComparison(
      [
        item('a', 'Sword A', { attack: { base: 10, max: 30 }, defense: { base: 0, max: 0 }, price: { base: 10, max: 20 } }),
      ],
      metrics,
    )
    expect(model.axes.map((axis) => axis.key)).toEqual(['attack', 'price'])
    expect(model.omitted.map((entry) => entry.key)).toEqual(['defense'])
  })
})
