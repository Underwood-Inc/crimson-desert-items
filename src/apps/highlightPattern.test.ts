import { describe, expect, test } from 'vitest'
import { buildAtFacets } from '../molecules/search/atSuggestions.ts'
import {
  countHighlightMatches,
  extractHighlightPatterns,
  segmentHighlightText,
} from '../molecules/search/highlightPattern.ts'

describe('extractHighlightPatterns', () => {
  const facets = buildAtFacets({
    categories: ['weapons', 'armor'],
    subcategories: ['Swords'],
    metrics: [{ key: 'attack', label: 'Attack', unit: 'flat', metricGroup: 'combat' }],
    rarities: ['Common'],
    tiers: ['T1'],
    characters: ['Kliff'],
  })

  test('returns empty for blank queries', () => {
    expect(extractHighlightPatterns('   ')).toEqual([])
  })

  test('extracts quoted phrases, terms, prefix wildcards, and OR groups', () => {
    expect(extractHighlightPatterns('"Bekker Axe" iron | bek*')).toEqual([
      { kind: 'literal', value: 'bekker axe' },
      { kind: 'literal', value: 'iron' },
      { kind: 'prefix', value: 'bek' },
    ])
  })

  test('resolves @ facet labels without @ syntax', () => {
    const patterns = extractHighlightPatterns('@weapons bekker', { facets })
    expect(patterns).toEqual(
      expect.arrayContaining([
        { kind: 'literal', value: 'Weapons' },
        { kind: 'literal', value: 'weapon' },
        { kind: 'literal', value: 'bekker' },
      ]),
    )
  })

  test('drops incomplete @ tokens', () => {
    expect(
      extractHighlightPatterns('@we bekker', {
        facets,
        isCompleteAtToken: (token) => token === 'weapons',
      }),
    ).toEqual([{ kind: 'literal', value: 'bekker' }])
  })
})

describe('segmentHighlightText', () => {
  const patterns = extractHighlightPatterns('iron ore | bek*')

  test('returns plain segment when patterns are empty', () => {
    expect(segmentHighlightText('Plain text', [])).toEqual([{ kind: 'plain', text: 'Plain text' }])
  })

  test('highlights case-insensitively without duplicating text', () => {
    expect(segmentHighlightText('Iron Ore is iron', patterns)).toEqual([
      { kind: 'mark', text: 'Iron' },
      { kind: 'plain', text: ' ' },
      { kind: 'mark', text: 'Ore' },
      { kind: 'plain', text: ' is ' },
      { kind: 'mark', text: 'iron' },
    ])
  })

  test('merges overlapping literal and prefix ranges', () => {
    const merged = segmentHighlightText('Bekker', extractHighlightPatterns('bek* bekker'))
    expect(merged).toEqual([{ kind: 'mark', text: 'Bekker' }])
  })

  test('handles regex metacharacters in literals safely', () => {
    const segments = segmentHighlightText('cost is $5.00 (sale)', extractHighlightPatterns('$5.00'))
    expect(segments.some((entry) => entry.kind === 'mark' && entry.text === '$5.00')).toBe(true)
  })

  test('highlights quoted phrases as contiguous spans', () => {
    const segments = segmentHighlightText('The Bekker Axe hits hard', extractHighlightPatterns('"bekker axe"'))
    expect(segments).toEqual([
      { kind: 'plain', text: 'The ' },
      { kind: 'mark', text: 'Bekker Axe' },
      { kind: 'plain', text: ' hits hard' },
    ])
  })
})

describe('countHighlightMatches', () => {
  test('counts merged spans once per visible hit', () => {
    const patterns = extractHighlightPatterns('iron')
    expect(countHighlightMatches('iron Iron IRON', patterns)).toBe(3)
    expect(
      countHighlightMatches('ironwork', extractHighlightPatterns('iron*')),
    ).toBe(1)
  })
})