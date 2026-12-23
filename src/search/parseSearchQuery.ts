/**
 * Human-friendly search query parser.
 *
 * Ported from the shared search-query-parser:
 * - Quoted exact phrases: "exact phrase"
 * - Space-separated AND terms: term1 term2
 * - Pipe-separated OR groups: term1 | term2
 * - Trailing * prefix matches: term*
 */

export interface SearchQueryResult {
  exactPhrases: string[]
  orGroups: string[][]
  hasContent: boolean
}

export function parseSearchQuery(query: string): SearchQueryResult {
  const trimmed = query.trim()

  if (!trimmed) {
    return {
      exactPhrases: [],
      orGroups: [],
      hasContent: false,
    }
  }

  const exactPhrases: string[] = []
  let processedQuery = trimmed.replace(/"([^"]+)"/g, (_match, phrase: string) => {
    exactPhrases.push(phrase.toLowerCase())
    return ''
  })

  processedQuery = processedQuery.trim()

  const orGroups: string[][] = []

  if (processedQuery) {
    const groups = processedQuery
      .split('|')
      .map((group) => group.trim())
      .filter((group) => group.length > 0)

    for (const group of groups) {
      const andTerms = group.split(/\s+/).filter((term) => term.length > 0)
      if (andTerms.length > 0) {
        orGroups.push(andTerms)
      }
    }
  }

  return {
    exactPhrases,
    orGroups,
    hasContent: exactPhrases.length > 0 || orGroups.length > 0,
  }
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((token) => token.length > 0)
}

function matchesTerm(searchText: string, term: string): boolean {
  const normalized = term.toLowerCase()
  if (normalized.endsWith('*') && normalized.length > 1) {
    const prefix = normalized.slice(0, -1)
    return tokenize(searchText).some((token) => token.startsWith(prefix))
  }
  return searchText.includes(normalized)
}

export function matchesSearchQuery(text: string, query: string): boolean {
  const parsed = parseSearchQuery(query)
  if (!parsed.hasContent) {
    return true
  }

  const searchText = text.toLowerCase()

  for (const phrase of parsed.exactPhrases) {
    if (!searchText.includes(phrase)) {
      return false
    }
  }

  if (parsed.orGroups.length === 0) {
    return parsed.exactPhrases.length > 0
  }

  return parsed.orGroups.some((orGroup) =>
    orGroup.every((term) => matchesTerm(searchText, term)),
  )
}

export function matchesSearchQueryFields(
  fields: Record<string, string | undefined>,
  query: string,
): boolean {
  const searchText = Object.values(fields)
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .map((value) => value.toLowerCase())
    .join(' ')

  return matchesSearchQuery(searchText, query)
}
