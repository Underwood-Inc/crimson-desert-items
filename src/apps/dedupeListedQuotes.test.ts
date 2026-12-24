import { describe, expect, test } from 'vitest'
import { dedupeListedQuotes } from '../molecules/catalog/dedupeListedQuotes.ts'

describe('dedupeListedQuotes', () => {
  test('keeps one row per amount', () => {
    const quote = {
      value: 1000,
      text: '1000',
      label: 'Listed price',
      currency: 'copper' as const,
      kind: 'listed' as const,
    }
    expect(dedupeListedQuotes([quote, quote])).toHaveLength(1)
  })
})