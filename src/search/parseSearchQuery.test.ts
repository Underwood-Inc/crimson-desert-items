import { describe, expect, it } from 'vitest'
import { matchesSearchQuery, parseSearchQuery } from './parseSearchQuery.ts'

describe('parseSearchQuery', () => {
  it('extracts quoted phrases and OR groups', () => {
    expect(parseSearchQuery('"exact phrase" term1 | term2 term3')).toEqual({
      exactPhrases: ['exact phrase'],
      orGroups: [['term1'], ['term2', 'term3']],
      hasContent: true,
    })
  })
})

describe('matchesSearchQuery', () => {
  const haystack = 'Bekker Axe Common weapon crafted at Smith using Iron Ore'

  it('matches empty queries', () => {
    expect(matchesSearchQuery(haystack, '   ')).toBe(true)
  })

  it('requires quoted exact phrases', () => {
    expect(matchesSearchQuery(haystack, '"bekker axe"')).toBe(true)
    expect(matchesSearchQuery(haystack, '"axe bekker"')).toBe(false)
  })

  it('requires every space-separated AND term', () => {
    expect(matchesSearchQuery(haystack, 'bekker iron')).toBe(true)
    expect(matchesSearchQuery(haystack, 'bekker silver')).toBe(false)
  })

  it('matches any pipe-separated OR group', () => {
    expect(matchesSearchQuery(haystack, 'silver | iron')).toBe(true)
    expect(matchesSearchQuery(haystack, 'silver | gold')).toBe(false)
  })

  it('treats a trailing asterisk as a prefix match', () => {
    expect(matchesSearchQuery(haystack, 'bek*')).toBe(true)
    expect(matchesSearchQuery(haystack, 'smith*')).toBe(true)
    expect(matchesSearchQuery(haystack, 'zz*')).toBe(false)
    expect(matchesSearchQuery(haystack, 'ron*')).toBe(false)
  })
})
