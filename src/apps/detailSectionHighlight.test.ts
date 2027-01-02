import { describe, expect, test } from 'vitest'
import {
  detailSectionPlainTexts,
  detailSectionSearchBadge,
  detailSectionSearchHitCount,
} from '../molecules/search/detailSectionHighlight.ts'
import { extractHighlightPatterns } from '../molecules/search/highlightPattern.ts'

describe('detailSectionHighlight', () => {
  test('collects plain text from text, list, table, and accordion sections', () => {
    expect(detailSectionPlainTexts({ kind: 'text', text: 'Hello' })).toEqual(['Hello'])
    expect(detailSectionPlainTexts({ kind: 'list', items: ['a', 'b'] })).toEqual(['a', 'b'])
    expect(
      detailSectionPlainTexts({
        kind: 'table',
        rows: [['x', { text: 'y' }]],
      }),
    ).toEqual(['x', 'y'])
    expect(
      detailSectionPlainTexts({
        kind: 'node',
        accordionSearchTexts: ['accordion only'],
      }),
    ).toEqual(['accordion only'])
    expect(detailSectionPlainTexts({ kind: 'node' })).toEqual([])
  })

  test('counts highlight matches across section text', () => {
    const patterns = extractHighlightPatterns('iron')
    const hits = detailSectionSearchHitCount(
      { kind: 'list', items: ['Iron Ore', 'Copper', 'iron tool'] },
      patterns,
    )
    expect(hits).toBeGreaterThan(0)
    expect(detailSectionSearchHitCount({ kind: 'text', text: 'none' }, [])).toBe(0)
  })

  test('formats search badges for collapsed sections with hits', () => {
    expect(detailSectionSearchBadge(0, false)).toBeNull()
    expect(detailSectionSearchBadge(2, true)).toBeNull()
    expect(detailSectionSearchBadge(1, false)).toBe('1 match')
    expect(detailSectionSearchBadge(3, false)).toBe('3 matches')
  })
})