import type { AtFacet } from './atSuggestions.ts'
import {
  resolveFuzzyNameWordsForTerm,
  type FuzzyTermAssist,
  type NameWordFuzzyIndex,
} from './nameWordFuzzy.ts'
import {
  dropIncompleteAtToken,
  normalizeAtToken,
  parseSearchQuery,
} from './parseSearchQuery.ts'

export type HighlightPattern =
  | { kind: 'literal'; value: string }
  | { kind: 'prefix'; value: string }

export type TextSegment =
  | { kind: 'plain'; text: string }
  | { kind: 'mark'; text: string }

interface CharRange {
  start: number
  end: number
}

function mergeRanges(ranges: CharRange[]): CharRange[] {
  if (ranges.length === 0) return []
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end)
  const merged: CharRange[] = [sorted[0]!]
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i]!
    const last = merged[merged.length - 1]!
    if (current.start <= last.end) {
      last.end = Math.max(last.end, current.end)
    } else {
      merged.push(current)
    }
  }
  return merged
}

function literalRanges(text: string, literal: string): CharRange[] {
  const needle = literal.toLowerCase()
  if (!needle) return []
  const haystack = text.toLowerCase()
  const ranges: CharRange[] = []
  let index = 0
  while (index < haystack.length) {
    const found = haystack.indexOf(needle, index)
    if (found === -1) break
    ranges.push({ start: found, end: found + needle.length })
    index = found + Math.max(needle.length, 1)
  }
  return ranges
}

function prefixRanges(text: string, prefix: string): CharRange[] {
  const normalizedPrefix = prefix.toLowerCase()
  if (!normalizedPrefix) return []
  const ranges: CharRange[] = []
  const pattern = /[a-z0-9]+/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const word = match[0]
    if (word.toLowerCase().startsWith(normalizedPrefix)) {
      ranges.push({ start: match.index, end: match.index + word.length })
    }
  }
  return ranges
}

export function segmentHighlightText(text: string, patterns: readonly HighlightPattern[]): TextSegment[] {
  if (!text || patterns.length === 0) {
    return [{ kind: 'plain', text }]
  }

  const ranges = mergeRanges(
    patterns.flatMap((pattern) =>
      pattern.kind === 'literal'
        ? literalRanges(text, pattern.value)
        : prefixRanges(text, pattern.value),
    ),
  )

  if (ranges.length === 0) {
    return [{ kind: 'plain', text }]
  }

  const segments: TextSegment[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({ kind: 'plain', text: text.slice(cursor, range.start) })
    }
    if (range.end > range.start) {
      segments.push({ kind: 'mark', text: text.slice(range.start, range.end) })
    }
    cursor = range.end
  }
  if (cursor < text.length) {
    segments.push({ kind: 'plain', text: text.slice(cursor) })
  }
  return segments
}

export function countHighlightMatches(text: string, patterns: readonly HighlightPattern[]): number {
  if (!text || patterns.length === 0) return 0
  const ranges = mergeRanges(
    patterns.flatMap((pattern) =>
      pattern.kind === 'literal'
        ? literalRanges(text, pattern.value)
        : prefixRanges(text, pattern.value),
    ),
  )
  return ranges.length
}

export function atTokenHighlightValues(token: string, facets: readonly AtFacet[]): string[] {
  const needle = normalizeAtToken(token)
  if (!needle) return []

  const values = new Set<string>()
  for (const facet of facets) {
    const exact = facet.aliases.some((alias) => normalizeAtToken(alias) === needle)
    if (!exact) continue
    values.add(facet.label)
    for (const alias of facet.aliases) {
      if (alias.trim().length > 0) values.add(alias)
    }
    const trimmed = token.trim()
    if (trimmed.length > 0) values.add(trimmed)
  }

  return [...values]
}

export function extractHighlightPatterns(
  query: string,
  options?: {
    facets?: ReadonlyArray<AtFacet>
    isCompleteAtToken?: (token: string) => boolean
    fuzzyAssist?: FuzzyTermAssist
    /** Name vocabulary only — avoids SQLite on the main thread while highlighting. */
    nameFuzzyIndex?: NameWordFuzzyIndex
  },
): HighlightPattern[] {
  const isComplete = options?.isCompleteAtToken ?? (() => true)
  const effective = dropIncompleteAtToken(query.trim(), isComplete)
  if (!effective) return []

  const parsed = parseSearchQuery(effective)
  const patterns: HighlightPattern[] = []
  const seenLiteral = new Set<string>()
  const seenPrefix = new Set<string>()

  const addLiteral = (raw: string) => {
    const value = raw.trim()
    if (!value) return
    const key = value.toLowerCase()
    if (seenLiteral.has(key)) return
    seenLiteral.add(key)
    patterns.push({ kind: 'literal', value })
  }

  const addTerm = (term: string) => {
    const trimmed = term.trim()
    if (!trimmed) return
    if (trimmed.endsWith('*') && trimmed.length > 1) {
      const prefix = trimmed.slice(0, -1)
      if (!prefix) return
      const key = prefix.toLowerCase()
      if (seenPrefix.has(key)) return
      seenPrefix.add(key)
      patterns.push({ kind: 'prefix', value: prefix })
      return
    }
    if (options?.nameFuzzyIndex) {
      const fuzzyWords = options.nameFuzzyIndex.findFuzzyNameWords(trimmed)
      if (
        fuzzyWords.length > 0 &&
        !options.nameFuzzyIndex.hasExactNameWord(trimmed)
      ) {
        for (const word of fuzzyWords) {
          addLiteral(word)
        }
        return
      }
    } else if (options?.fuzzyAssist) {
      const fuzzyWords = resolveFuzzyNameWordsForTerm(trimmed, options.fuzzyAssist)
      if (fuzzyWords.length > 0) {
        for (const word of fuzzyWords) {
          addLiteral(word)
        }
        return
      }
    }
    addLiteral(trimmed)
  }

  for (const phrase of parsed.exactPhrases) {
    addLiteral(phrase)
  }

  for (const clause of parsed.orClauses) {
    for (const term of clause.terms) {
      addTerm(term)
    }
    for (const atToken of clause.atTokens) {
      if (options?.facets) {
        for (const value of atTokenHighlightValues(atToken, options.facets)) {
          addLiteral(value)
        }
      } else {
        addLiteral(atToken)
      }
    }
  }

  return patterns
}

export function highlightPatternsActive(patterns: readonly HighlightPattern[]): boolean {
  return patterns.length > 0
}