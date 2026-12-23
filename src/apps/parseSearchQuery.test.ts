import { describe, expect, test } from 'vitest'
import {
  dropIncompleteAtToken,
  matchesSearchQuery,
  parseSearchQuery,
  readActiveAtToken,
  replaceActiveAtToken,
} from '../molecules/search/parseSearchQuery.ts'

describe('parseSearchQuery', () => {
  test('extracts quoted phrases and OR groups', () => {
    expect(parseSearchQuery('"exact phrase" term1 | term2 term3')).toEqual({
      exactPhrases: ['exact phrase'],
      orGroups: [['term1'], ['term2', 'term3']],
      orClauses: [
        { terms: ['term1'], atTokens: [] },
        { terms: ['term2', 'term3'], atTokens: [] },
      ],
      atTokens: [],
      hasContent: true,
    })
  })

  test('extracts @ filters without dropping AND, OR, or quoted phrases', () => {
    expect(parseSearchQuery('@weapons "Bekker Axe" sword | @armor bek*')).toEqual({
      exactPhrases: ['bekker axe'],
      orGroups: [['sword'], ['bek*']],
      orClauses: [
        { terms: ['sword'], atTokens: ['weapons'] },
        { terms: ['bek*'], atTokens: ['armor'] },
      ],
      atTokens: ['weapons', 'armor'],
      hasContent: true,
    })
  })

  test('keeps quoted @ values with spaces', () => {
    expect(parseSearchQuery('@"Chest Armor" @criticalRate')).toMatchObject({
      atTokens: ['Chest Armor', 'criticalRate'],
      orGroups: [],
      hasContent: true,
    })
  })
})

describe('matchesSearchQuery', () => {
  const haystack = 'Bekker Axe Common weapon crafted at Smith using Iron Ore'

  test('matches empty queries', () => {
    expect(matchesSearchQuery(haystack, '   ')).toBe(true)
  })

  test('requires quoted exact phrases', () => {
    expect(matchesSearchQuery(haystack, '"bekker axe"')).toBe(true)
    expect(matchesSearchQuery(haystack, '"axe bekker"')).toBe(false)
  })

  test('requires every space-separated AND term', () => {
    expect(matchesSearchQuery(haystack, 'bekker iron')).toBe(true)
    expect(matchesSearchQuery(haystack, 'bekker silver')).toBe(false)
  })

  test('matches any pipe-separated OR group', () => {
    expect(matchesSearchQuery(haystack, 'silver | iron')).toBe(true)
    expect(matchesSearchQuery(haystack, 'silver | gold')).toBe(false)
  })

  test('treats a trailing asterisk as a prefix match', () => {
    expect(matchesSearchQuery(haystack, 'bek*')).toBe(true)
    expect(matchesSearchQuery(haystack, 'smith*')).toBe(true)
    expect(matchesSearchQuery(haystack, 'zz*')).toBe(false)
    expect(matchesSearchQuery(haystack, 'ron*')).toBe(false)
  })

  test('still applies text terms when @ filters are present', () => {
    expect(matchesSearchQuery(haystack, '@weapons bekker')).toBe(true)
    expect(matchesSearchQuery(haystack, '@weapons silver')).toBe(false)
  })
})

describe('active @ token helpers', () => {
  test('reads and replaces the @ token being typed', () => {
    expect(readActiveAtToken('@we')).toEqual({ start: 0, text: 'we' })
    expect(readActiveAtToken('iron @crit')).toEqual({ start: 5, text: 'crit' })
    expect(readActiveAtToken('@"Chest')).toEqual({ start: 0, text: 'Chest' })
    expect(replaceActiveAtToken('iron @we', '@weapons')).toBe('iron @weapons ')
    expect(dropIncompleteAtToken('@we', (token) => token === 'weapons')).toBe('')
    expect(dropIncompleteAtToken('@weapons', (token) => token === 'weapons')).toBe('@weapons')
  })
})
