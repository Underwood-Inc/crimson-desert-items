import { describe, expect, test } from 'vitest'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import {
  addAlternative,
  addChip,
  addStat,
  chipsFromTokens,
  draftFor,
  extraCovered,
  humanizeRefinementStatLine,
  levelLabel,
  materialSignature,
  materialTextCovered,
  parseLooseMaterials,
  parseNumeric,
  parseStatText,
  perkStat,
  readChip,
  rememberMaterialSet,
  splitMaterials,
  splitStoredStat,
  splitValueAndRest,
  statsFromLooseTokens,
  statsFromTokens,
  tokensForLevel,
  uniquePush,
} from './refinementHelpers.ts'
import { buildRefinementView } from './refinementView.ts'

const chip = (quantity: string, name: string) => ({ quantity, name, icon: null })

describe('refinement token parsing', () => {
  test('keeps drafts free of blank, duplicate, and "alt" entries', () => {
    const list = ['a']
    for (const value of ['—', '-', ' ', 'a', 'b']) uniquePush(list, value)
    expect(list).toEqual(['a', 'b'])

    const draft = draftFor(new Map(), 1)
    addStat(draft, 'Attack', '—', null)
    addStat(draft, 'Attack', ' ', null)
    addStat(draft, '123', '—', null)
    addStat(draft, 'Guard', '', null)
    expect([...draft.stats.keys()]).toEqual(['Attack', 'Guard'])
    addStat(draft, 'Attack', '12', 12)
    addStat(draft, 'Attack', '12.5', 12.5)
    addStat(draft, 'Attack', '14', 14)
    addStat(draft, 'Attack', '14', 14)
    addStat(draft, 'Ward', 'Glowing', null)
    addStat(draft, 'Ward', 'Lv 3', null)
    addStat(draft, 'Ward', '5', 5)
    expect(draft.stats.get('Attack')).toEqual({ value: '12', numeric: 12, stored: ['12', '14'] })
    expect(draft.stats.get('Ward')).toEqual({ value: 'Lv 3', numeric: 5, stored: ['Lv 3', '5'] })

    addChip(draft, chip('x2', 'Iron'))
    addChip(draft, chip('x2', 'Iron'))
    addChip(draft, chip('2×', 'iron'))
    addChip(draft, chip('x1', '  '))
    addChip(draft, chip('x1', '+1 alt'))
    expect(draft.materials).toEqual([chip('x2', 'Iron')])

    const alternative = { label: 'alt', chips: [chip('x1', 'Wood')], stored: ['first'] }
    addAlternative(draft, alternative)
    addAlternative(draft, { ...alternative, stored: ['first'] })
    addAlternative(draft, { ...alternative, stored: ['second'] })
    addAlternative(draft, { label: 'other', chips: [], stored: [] })
    expect(draft.alternatives).toHaveLength(2)
    expect(draft.alternatives[0]!.stored).toEqual(['first', 'second'])

    rememberMaterialSet(draft, [], 'ignored')
    rememberMaterialSet(draft, [chip('x2', 'Iron')], ' ')
    rememberMaterialSet(draft, [chip('x2', 'Iron')], 'row text')
    expect(draft.materialSets.map((entry) => entry.stored)).toEqual([['row text']])
    expect(levelLabel(3, [])).toBe('+3')
    expect(levelLabel(3, ['3'])).toBe('3')
  })

  test('reads quantity/name chips in either order', () => {
    expect(readChip(['Iron Ore x2'], 0)?.chip).toEqual(chip('x2', 'Iron Ore'))
    expect(readChip(['2x Iron'], 0)?.chip).toEqual(chip('2×', 'Iron'))
    expect(readChip(['x2', 'Wood'], 0)).toEqual({ chip: chip('x2', 'Wood'), next: 2 })
    expect(readChip(['Wood', 'x4'], 0)).toEqual({ chip: chip('x4', 'Wood'), next: 2 })
    expect(readChip(['x2', '+3'], 0)).toBeNull()
    expect(readChip(['Wood'], 0)).toBeNull()
    expect(readChip([], 0)).toBeNull()
  })

  test('groups alternative materials with and without "or" separators', () => {
    expect(chipsFromTokens(['+1 alt', 'x2', 'Wood', 'noise', 'Iron', 'x1'])).toEqual({
      materials: [chip('x1', 'Iron')],
      alternatives: [{ label: '+1 alt', chips: [chip('x2', 'Wood')], stored: [] }],
    })
    const either = chipsFromTokens(['alt', 'x2', 'Wood', 'or', 'x1', 'Stone'])
    expect(either.alternatives.map((entry) => entry.chips[0]!.name)).toEqual(['Wood', 'Stone'])
    expect(chipsFromTokens(['alt']).alternatives).toEqual([{ label: 'alt', chips: [], stored: [] }])
    expect(chipsFromTokens(['or']).alternatives).toEqual([])
  })

  test('splits combined material strings and skips numeric-only names', () => {
    expect(splitMaterials('—')).toEqual([])
    expect(splitMaterials('2× Iron Ore 3× 9')).toEqual([chip('2×', 'Iron Ore')])
    expect(splitMaterials('Iron x2 77 x5 Wood x3 +1 alt Stone x1')).toEqual([chip('x2', 'Iron'), chip('x3', 'Wood')])
    expect(parseLooseMaterials('')).toEqual([])
    expect(parseLooseMaterials('x2 Iron Ore')).toEqual([chip('x2', 'Iron Ore')])
    expect(parseLooseMaterials('2x Iron')).toEqual([chip('2×', 'Iron')])
    expect(parseLooseMaterials('Iron Ore x2')).toEqual([chip('x2', 'Iron Ore')])
    expect(materialSignature('Iron x2 Wood x3')).toBeNull()
    expect(parseNumeric(Number.POSITIVE_INFINITY)).toBeNull()
    expect(parseNumeric('none')).toBeNull()
    expect(parseNumeric('1,234.5')).toBe(1234.5)
  })

  test('collects only the requested level tokens', () => {
    const tokens = ['+1', 'a', '+2', 'b', '2', 'c', '+3', 'd']
    const levels = new Set(['+1', '+2', '+3', '2'])
    expect(tokensForLevel(tokens, 2, ['+2', 'junk', '2'], levels)).toEqual(['b', '2', 'c'])
    expect(tokensForLevel(tokens, 9, [], new Set())).toEqual([])
    expect(tokensForLevel(['+4', 'z'], 4, ['4'], new Set())).toEqual(['z'])
  })

  test('labels free-form stat text and perks', () => {
    const labels = ['Attack', 'Attack Speed', '']
    expect(splitStoredStat('', labels)).toBeNull()
    expect(splitStoredStat('Attack', labels)).toEqual({ label: 'Attack', value: '' })
    expect(splitStoredStat('Swift Lv 2', labels)).toEqual({ label: 'Swift', value: 'Lv 2' })
    expect(splitStoredStat('just words', labels)).toBeNull()
    expect(splitValueAndRest('abc')).toEqual({ value: '', rest: 'abc' })
    expect(perkStat('', labels)).toBeNull()
    expect(perkStat('123', labels)).toBeNull()
    expect(perkStat('Glow', labels)).toEqual({ label: 'Glow', value: '' })

    expect(parseStatText('Refinement +3', labels)).toEqual([])
    expect(parseStatText('123', labels)).toEqual([])
    expect(parseStatText('AttackX 5', labels)).toEqual([{ label: 'AttackX 5', value: '' }])
    expect(parseStatText('AttackLv 2', labels)).toEqual([{ label: 'Attack', value: 'Lv 2' }])
    expect(parseStatText('Bright Attack 5 Swift Attack Speed: 3', labels)).toEqual([
      { label: 'Bright', value: '' },
      { label: 'Attack', value: '5' },
      { label: 'Swift', value: '' },
      { label: 'Attack Speed', value: '3' },
    ])
    expect(parseStatText('12 Attack 5 / ', labels)).toEqual([{ label: 'Attack', value: '5' }])
    expect(parseStatText('/ Attack 5', labels)).toEqual([{ label: 'Attack', value: '5' }])

    expect(statsFromTokens(['Attack', '5', 'Attack Speed 3', 'Crit', '7', 'Glow', 'level', 'x2', 'Never'], labels)).toEqual([
      { label: 'Attack', value: '5' },
      { label: 'Attack Speed', value: '3' },
      { label: 'Crit', value: '7' },
      { label: 'Glow', value: '' },
    ])
    expect(
      statsFromLooseTokens(['Refinement', '+3', '', '5', 'Attack', 'Attack Speed', '3', 'Attack: 4', 'Glow', '12'], ['Attack', 'Attack Speed']),
    ).toEqual([
      { label: 'Attack', value: '5' },
      { label: 'Attack Speed', value: '3' },
      { label: 'Attack', value: '4' },
      { label: 'Glow', value: '' },
    ])
  })

  test('recognizes text that the structured view already shows', () => {
    const view = {
      materials: [chip('x2', 'Iron')],
      alternatives: [{ label: 'alt', chips: [chip('x1', 'Wood')], stored: [] }],
    }
    expect(materialTextCovered(' ', view)).toBe(true)
    expect(materialTextCovered('Some prose', view)).toBe(false)
    expect(materialTextCovered('Iron x2', view)).toBe(true)
    expect(materialTextCovered('Stone x1', view)).toBe(false)
    expect(materialTextCovered('+1 alt Wood x1 or Iron x2', view)).toBe(true)
    expect(materialTextCovered('+1 alt', view)).toBe(false)
    expect(materialTextCovered('+1 alt Stone x9', view)).toBe(false)
    expect(materialTextCovered('or', view)).toBe(false)

    const level = {
      level: 3,
      label: '+3',
      stats: [
        { label: 'Attack', value: '12', delta: null, stored: ['13'] },
        { label: 'Glow', value: '', delta: null, stored: [] },
      ],
    } as unknown as Parameters<typeof extraCovered>[1]
    expect(extraCovered('', level, [])).toBe(true)
    expect(extraCovered('+3', level, [])).toBe(true)
    expect(extraCovered('Refinement +3 Attack 12 13 Glow', level, [])).toBe(true)
    expect(extraCovered('+3 unrelated words', level, [])).toBe(false)
    expect(humanizeRefinementStatLine('  ')).toBe('')
    expect(humanizeRefinementStatLine('Foo_Level_Ship3')).toMatch(/ 3$/)
    expect(humanizeRefinementStatLine('level_ship bonus')).toContain('bonus')
  })
})

const metrics = new Map<string, MetricDefinition>([
  ['atk', { key: 'atk', label: 'Attack', unit: 'flat', group: 'g', higherIsBetter: true, itemCount: 1 }],
])

function build(parts: Partial<ItemRecord>) {
  const item = { refinement: [], refinementAlternatives: [], sections: [], ...parts } as unknown as ItemRecord
  return buildRefinementView(item, metrics, (name) => (name === 'Iron Ore' ? 'iron.png' : null))
}

function section(title: string, extra: Record<string, unknown>) {
  return { collection: 'c', title, lines: [], lineTokens: [], tables: [], links: [], ...extra }
}

const row = (cells: Array<string | number>, rowClass: string | null = null) => ({ rowClass, cells })

describe('buildRefinementView', () => {
  test('returns an empty model when an item has no refinement data', () => {
    expect(build({}).kind).toBe('none')
    expect(build({ sections: [section('Notes', { lines: ['x'] })] }).levels).toEqual([])
  })

  test('merges structured levels, alternatives, tables, and links into one gauge', () => {
    const model = build({
      refinement: [
        { level: 1, price: 1000.4, stats: { atk: 5, mystery: 2 }, materials: [{ name: 'Iron Ore', quantity: 2 }] },
        { level: 2, price: null, stats: { atk: 7 }, materials: [] },
      ],
      refinementAlternatives: [
        { label: '+1 alt', text: 'x1 Wood' },
        { label: '2', text: 'Stone' },
        { label: 'misc alt', text: 'Odd' },
        { label: '+2 alt', text: '' },
      ],
      sections: [
        section('Stats', { lineTokens: ['Refinement', '+2', 'Attack', '7'] }),
        section('Stats', { lineTokens: ['Refinement', 'soon'], lines: ['Refinement soon maybe'] }),
        section('Refinement notes', { lines: ['Loose line'], links: ['Orphan x9'] }),
        section('Refinement', {
          lineTokens: ['Level', '+1', 'Attack', '5', '2×', 'Iron Ore', 'or', 'x3', 'Tin', '+2', 'Fusion', 'Materials', 1000],
          tables: [
            {
              headers: ['Level', 'Stats', 'Materials', 'Price', 'Crit', ''],
              rows: [
                row(['+1', 'Attack 5', '2× Iron Ore', 1000, 3, 'skip']),
                row(['2× Iron Ore'], 'mat-row-mobile'),
                row(['Mobile extra'], 'mat-row-mobile'),
                row([], 'mat-row-mobile'),
                row(['Totals', 'line']),
                row(['+2', 'Glimmer', '—', 1500]),
                row(['+3', '', 'Bring an abyss artifact']),
              ],
            },
          ],
          links: ['2× Iron Ore', 'Wood x1', 'Mystery x4', 'abyss artifact'],
        }),
      ],
    })

    expect(model.kind).toBe('gauge')
    expect([model.minLevel, model.maxLevel]).toEqual([1, 3])
    const [one, two, three] = model.levels
    expect(one!.materials).toContainEqual({ quantity: '2×', name: 'Iron Ore', icon: 'iron.png' })
    expect(one!.stats).toContainEqual(expect.objectContaining({ label: 'Attack', value: '5' }))
    expect(one!.stats).toContainEqual(expect.objectContaining({ label: 'Crit', value: '3' }))
    expect(one!.priceLabel).toBe('Silver Price')
    expect(one!.alternatives.map((entry) => entry.label)).toContain('alt')
    expect(two!.reachedFrom).toBe('+1')
    expect(two!.stats.find((stat) => stat.label === 'Attack')!.delta).toBe('+2')
    expect(three!.materialText).toContain('Bring an abyss artifact')
    expect(model.artifactLevel).toBe(3)
    expect(model.altLevels).toContain(1)
    expect(model.curves.find((curve) => curve.label === 'Attack')!.range).toBe('5 → 7')
    expect(model.curves.some((curve) => curve.price)).toBe(true)
    expect(model.leftover).toEqual(
      expect.arrayContaining(['misc alt Odd', 'Refinement soon maybe', 'Loose line', 'Orphan x9', 'Mobile extra', 'Totals line', 'Mystery x4', 'Fusion']),
    )
    expect(model.leftoverNotes).toHaveLength(model.leftover.length)
  })

  test('renders a lone +0 level as a single block, including a non-numeric price', () => {
    const model = build({
      sections: [section('Refinement', { tables: [{ headers: ['Level', 'Price'], rows: [row(['+0', 'Ask'])] }] })],
    })
    expect(model.kind).toBe('single')
    expect(model.singleText).toContain('Silver Price Ask')
    expect(model.curves).toEqual([])

    const numeric = build({ refinement: [{ level: 0, price: 250, stats: {}, materials: [{ name: 'Wood', quantity: 1 }] }] })
    expect(numeric.singleText).toContain('1× Wood')
    expect(numeric.singleText.some((text) => text.includes('250'))).toBe(false)
  })

  test('falls back to a text-stat curve and mixed price labels', () => {
    const model = build({
      sections: [
        section('Refinement', {
          tables: [
            {
              headers: ['Level', 'Stats', 'Price'],
              rows: [row(['+1', '12', 'Ask']), row(['+2', '14', '500'])],
            },
          ],
        }),
      ],
    })
    expect(model.curves[0]).toMatchObject({ label: 'Stats', range: '12', values: [12, 14] })
    expect(model.curves[1]!.range.startsWith('Ask → ')).toBe(true)
    expect(model.levels[0]!.statText).toEqual(['12'])
  })
})
