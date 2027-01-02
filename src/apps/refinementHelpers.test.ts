import { describe, expect, test } from 'vitest'
import {
  addChip,
  addParsedStats,
  addStat,
  chipKey,
  chipsFromTokens,
  compact,
  draftFor,
  factKey,
  humanizeRefinementStatLine,
  isRefinementSection,
  levelLabel,
  levelNumber,
  LEVEL_TOKEN,
  parseLooseMaterials,
  parseNumeric,
  parseStatText,
  presentLevel,
  QUANTITY_TOKEN,
  quantityNumber,
  readChip,
  resolveIcon,
  sameFact,
  splitMaterials,
  splitStoredStat,
  splitValueAndRest,
  statsFromLooseTokens,
  statsFromTokens,
  tokensForLevel,
  uniquePush,
  materialTextCovered,
  statTextCovered,
  extraCovered,
  chipVisible,
  materialSignature,
} from '../molecules/catalog/refinementHelpers.ts'

describe('refinementHelpers primitives', () => {
  test('compact and factKey normalize comparable strings', () => {
    expect(compact('Iron  Ore')).toBe('ironore')
    expect(factKey('Attack: +5')).toBe(factKey('attack +5'))
    expect(sameFact('Iron Ore', 'iron ore')).toBe(true)
  })

  test('uniquePush ignores blanks and duplicates', () => {
    const list: string[] = []
    uniquePush(list, '  ')
    uniquePush(list, '—')
    uniquePush(list, 'Silver')
    uniquePush(list, 'Silver')
    expect(list).toEqual(['Silver'])
  })

  test('level parsing and labels', () => {
    expect(levelNumber('+3')).toBe(3)
    expect(levelNumber('bad')).toBeNull()
    expect(levelLabel(2, ['+2', '2'])).toBe('+2')
    expect(LEVEL_TOKEN.test('+10')).toBe(true)
    expect(QUANTITY_TOKEN.test('4×')).toBe(true)
  })

  test('resolveIcon falls back to base material name', () => {
    const iconFor = (name: string) => (name === 'Small Bone' ? 'icons/bone.webp' : null)
    expect(resolveIcon('Small Bone (+1)', iconFor)).toBe('icons/bone.webp')
    expect(resolveIcon('Unknown (+2)', iconFor)).toBeNull()
  })

  test('draftFor reuses level drafts', () => {
    const levels = new Map()
    const a = draftFor(levels, 1)
    const b = draftFor(levels, 1)
    expect(a).toBe(b)
    expect(a.level).toBe(1)
  })

  test('isRefinementSection matches stored section titles', () => {
    expect(isRefinementSection({ title: 'Refinement Materials', lines: [] })).toBe(true)
    expect(isRefinementSection({ title: 'Description', lines: [] })).toBe(false)
  })
})

describe('refinementHelpers parsing', () => {
  const labels = ['Attack', 'Defense', 'Stamina Regen']

  test('parses numeric, materials, and chips from token streams', () => {
    expect(parseNumeric('1,510')).toBe(1510)
    expect(parseNumeric('bad')).toBeNull()
    expect(splitMaterials('4× Iron Ore2× Copper Ore')).toEqual([
      { quantity: '4×', name: 'Iron Ore', icon: null },
      { quantity: '2×', name: 'Copper Ore', icon: null },
    ])
    expect(readChip(['4×', 'Iron Ore'], 0)?.chip.name).toBe('Iron Ore')
    const parsed = chipsFromTokens(['4×', 'Iron Ore', '+1 alt', '2×', 'Wood', 'or', '3×', 'Bone'])
    expect(parsed.materials.length).toBeGreaterThan(0)
    expect(parsed.alternatives.length).toBeGreaterThan(0)
    expect(quantityNumber('x4')).toBe('4')
    expect(chipKey({ quantity: '2×', name: 'Ore', icon: null })).toContain('ore')
  })

  test('splits stats from labels and free-form text', () => {
    expect(splitStoredStat('Attack: 12', labels)?.value).toBe('12')
    expect(splitValueAndRest('Lv 3 extra')).toEqual({ value: 'Lv 3', rest: 'extra' })
    expect(parseStatText('Attack 12 Defense 8', labels).length).toBeGreaterThan(0)
    const levelTokens = ['+2', 'Attack', '12', 'Iron Ore', '4×']
    expect(tokensForLevel(levelTokens, 2, ['+2'], new Set(['+2']))).not.toEqual([])
    expect(statsFromTokens(levelTokens, labels).length).toBeGreaterThan(0)
    expect(statsFromLooseTokens(['Attack', '12', 'Defense', '8'], labels).length).toBeGreaterThan(0)
    const draft = draftFor(new Map(), 1)
    addStat(draft, 'Attack', '12', 12)
    addParsedStats(draft, [{ label: 'Defense', value: '8' }])
    addChip(draft, { quantity: '2×', name: 'Ore', icon: null })
    expect(parseLooseMaterials('Wood x2 Stone x3').length).toBeGreaterThan(0)
    expect(humanizeRefinementStatLine('criticalRate +2%')).toContain('Critical')
  })

  test('presentLevel normalizes chips and hides duplicates', () => {
    const view = presentLevel(
      {
        level: 1,
        label: '+1',
        reachedFrom: '+0',
        stats: [{ label: 'Attack', value: '12', stored: [] }],
        materials: [{ quantity: '2×', name: 'Ore', icon: null }],
        alternatives: [],
        materialSets: [],
        price: '100',
        priceSilver: 1,
        priceLabel: 'Price',
        extra: [],
        statText: [],
        materialText: [],
        storedLevels: ['1'],
        notes: [],
      },
      labels,
      () => null,
    )
    expect(view.materials[0]?.name).toBe('Ore')
  })

  test('coverage helpers detect visible chips and leftover text', () => {
    const materials = [{ quantity: '2×', name: 'Ore', icon: null }]
    expect(chipVisible(materials, materials[0]!)).toBe(true)
    expect(materialSignature('Iron Ore x2')).toBeTruthy()
    expect(
      materialTextCovered('2× Ore', { materials, alternatives: [] }),
    ).toBe(true)
    expect(statTextCovered('Attack 12', [{ label: 'Attack', value: '12', stored: [] }], labels)).toBe(
      true,
    )
    expect(statTextCovered('', [], labels)).toBe(true)
  })
})