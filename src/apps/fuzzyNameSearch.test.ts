import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  buildNameWordTypoIndex,
  collectNameWords,
  isEditDistanceOne,
  NameWordFuzzyIndex,
  resolveFuzzyNameWordsForTerm,
} from '../molecules/search/nameWordFuzzy.ts'
import { extractHighlightPatterns } from '../molecules/search/highlightPattern.ts'
import { parseSearchQuery } from '../molecules/search/parseSearchQuery.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { compileSearchWithFuzzy } from '../plugs/sqlite/searchSql.ts'
import type { FuzzyTermAssist } from '../molecules/search/nameWordFuzzy.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

describe('name word fuzzy matching', () => {
  test('detects edit distance one (insert, delete, substitute, adjacent swap)', () => {
    expect(isEditDistanceOne('raccoon', 'racoon')).toBe(true)
    expect(isEditDistanceOne('racoon', 'raccoon')).toBe(true)
    expect(isEditDistanceOne('sword', 'word')).toBe(true)
    expect(isEditDistanceOne('sword', 'sowrd')).toBe(true)
    expect(isEditDistanceOne('abc', 'abcd')).toBe(true)
    expect(isEditDistanceOne('abcd', 'abc')).toBe(true)
    expect(isEditDistanceOne('abc', 'adc')).toBe(true)
    expect(isEditDistanceOne('abcd', 'acbd')).toBe(true)
    expect(isEditDistanceOne('sword', 'board')).toBe(false)
    expect(isEditDistanceOne('sword', 's')).toBe(false)
  })

  test('fuzzy index maps racoon to raccoon', () => {
    const words = collectNameWords(['Raccoon', 'Raccoon Cloth Hat', 'Pet Raccoon'])
    const index = new NameWordFuzzyIndex(words)
    expect(index.findFuzzyNameWords('racoon')).toContain('raccoon')
    const legacy = buildNameWordTypoIndex(words)
    expect(legacy.get('racoon')).toContain('raccoon')
  })

  test('does not fuzzy match terms shorter than four characters', () => {
    const assist: FuzzyTermAssist = {
      findFuzzyNameWords: new NameWordFuzzyIndex(['axe', 'axes']).findFuzzyNameWords.bind(
        new NameWordFuzzyIndex(['axe', 'axes']),
      ),
      termHasExactSearchMatch: () => false,
    }
    expect(resolveFuzzyNameWordsForTerm('axe', assist)).toEqual([])
    expect(resolveFuzzyNameWordsForTerm('ax', assist)).toEqual([])
  })

  test('skips fuzzy when exact search would match the term', () => {
    const assist: FuzzyTermAssist = {
      findFuzzyNameWords: () => ['sword'],
      termHasExactSearchMatch: () => true,
    }
    expect(resolveFuzzyNameWordsForTerm('sword', assist)).toEqual([])
    expect(resolveFuzzyNameWordsForTerm('sowrd', assist)).toEqual([])
  })

  test('highlight patterns use canonical name words for fuzzy queries', () => {
    const patterns = extractHighlightPatterns('racoon cloth', {
      nameFuzzyIndex: new NameWordFuzzyIndex(['Raccoon']),
    })
    expect(patterns.some((p) => p.kind === 'literal' && p.value.toLowerCase() === 'raccoon')).toBe(
      true,
    )
    expect(patterns.some((p) => p.kind === 'literal' && p.value === 'racoon')).toBe(false)
  })
})

describe('catalog SQLite fuzzy search', () => {
  const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))

  test('racoon finds raccoon items', () => {
    const rows = catalog.queryList({ ...DEFAULT_QUERY, search: 'racoon' })
    const ids = rows.map((row) => row.id)
    expect(ids).toContain('pet-raccoon')
    expect(ids).toContain('raccoon-cloth-hat')
  })

  test('exact raccoon still ranks before fuzzy-only dependents for combined queries', () => {
    const assist = catalog.getFuzzySearchAssist()
    const exact = catalog.queryList({ ...DEFAULT_QUERY, search: 'raccoon' })
    const fuzzy = catalog.queryList({ ...DEFAULT_QUERY, search: 'racoon' })
    expect(exact.length).toBeGreaterThan(0)
    expect(fuzzy.length).toBeGreaterThan(0)
    const exactIds = new Set(exact.map((row) => row.id))
    const firstFuzzy = fuzzy[0]!
    expect(exactIds.has(firstFuzzy.id) || firstFuzzy.name.toLowerCase().includes('raccoon')).toBe(
      true,
    )
    const { fuzzyTermsUsed } = compileSearchWithFuzzy('racoon', assist)
    expect(fuzzyTermsUsed.some((entry) => entry.term === 'racoon')).toBe(true)
  })

  test('other one-letter typos of real item names match', () => {
    const bekkerTypo = catalog.queryList({ ...DEFAULT_QUERY, search: 'bekkar' })
    expect(bekkerTypo.some((row) => row.name.startsWith('Bekker'))).toBe(true)
  })

  test('multi-word queries keep AND semantics with fuzzy on one term', () => {
    const rows = catalog.queryList({ ...DEFAULT_QUERY, search: 'racoon cloth' })
    expect(rows.some((row) => row.id === 'raccoon-cloth-hat')).toBe(true)
    expect(rows.every((row) => row.name.toLowerCase().includes('raccoon'))).toBe(true)
  })

  test('three-character query terms are not fuzzed', () => {
    const assist = catalog.getFuzzySearchAssist()
    expect(resolveFuzzyNameWordsForTerm('hat', assist)).toEqual([])
    const { fuzzyTermsUsed } = compileSearchWithFuzzy('hat', assist)
    expect(fuzzyTermsUsed).toHaveLength(0)
  })
})