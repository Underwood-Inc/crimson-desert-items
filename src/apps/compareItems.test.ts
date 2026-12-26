import { describe, expect, test } from 'vitest'
import { buildMetricComparison } from '../molecules/catalog/compareItems.ts'
import type { ItemRecord } from '../atoms/itemRecord.ts'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'

function item(id: string, name: string, attack: number, defense: number): ItemRecord {
  return {
    id,
    name,
    category: 'weapons',
    subcategory: 'Axe',
    rarity: 'Rare',
    tier: 'T1',
    usableBy: [],
    summary: '',
    description: '',
    descriptions: [],
    icon: null,
    metrics: {
      attack: { base: attack, max: attack },
      defense: { base: defense, max: defense },
    },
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
  ['attack', { key: 'attack', label: 'Attack', unit: 'flat', group: 'combat', higherIsBetter: true, itemCount: 2 }],
  ['defense', { key: 'defense', label: 'Defense', unit: 'flat', group: 'combat', higherIsBetter: true, itemCount: 2 }],
])

describe('buildMetricComparison', () => {
  test('marks the stronger max value as better and the weaker as worse', () => {
    const model = buildMetricComparison(
      [item('a', 'Axe A', 20, 4), item('b', 'Axe B', 12, 9)],
      metrics,
      'a',
    )
    const attack = model.rows.find((row) => row.key === 'attack')
    expect(attack?.cells.map((cell) => cell.tone)).toEqual(['better', 'worse'])
    expect(attack?.cells.map((cell) => cell.direction)).toEqual(['up', 'down'])
    expect(attack?.cells.map((cell) => cell.mark)).toEqual(['↑', '↓'])
    expect(model.columns[0]?.active).toBe(true)
  })

  test('compares one and three items with the same row model', () => {
    const one = buildMetricComparison([item('a', 'Axe A', 20, 4)], metrics, 'a')
    expect(one.columns).toHaveLength(1)
    expect(one.rows.find((row) => row.key === 'attack')?.cells).toHaveLength(1)

    const three = buildMetricComparison(
      [item('a', 'Axe A', 20, 4), item('b', 'Axe B', 12, 9), item('c', 'Axe C', 16, 9)],
      metrics,
      'b',
    )
    expect(three.columns).toHaveLength(3)
    expect(three.rows.find((row) => row.key === 'attack')?.cells.map((cell) => cell.tone)).toEqual([
      'better',
      'worse',
      'neutral',
    ])
  })

  test('compares effects when items have no metrics', () => {
    const left = item('a', 'Gear A', 0, 0)
    const right = item('b', 'Gear B', 0, 0)
    left.metrics = {}
    right.metrics = {}
    left.effects = [{ name: 'Ashen Blitz', category: 'skill' }]
    const model = buildMetricComparison([left, right], metrics, 'a')
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.cells.map((cell) => cell.tone)).toEqual(['better', 'missing'])
  })
})
