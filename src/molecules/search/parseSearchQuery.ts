/**
 * Human-friendly search query parser.
 *
 * Ported from the shared search-query-parser:
 * - Quoted exact phrases: "exact phrase"
 * - Space-separated AND terms: term1 term2
 * - Pipe-separated OR groups: term1 | term2
 * - Trailing * prefix matches: term*
 * - @ filters: @weapons, @attack, @"Chest Armor"
 */

export interface SearchOrClause {
  terms: string[]
  atTokens: string[]
}

export interface SearchQueryResult {
  exactPhrases: string[]
  orGroups: string[][]
  orClauses: SearchOrClause[]
  atTokens: string[]
  hasContent: boolean
}

interface ScanPiece {
  kind: 'text' | 'phrase' | 'at' | 'or'
  value: string
}

export function normalizeAtToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function formatAtInsert(value: string): string {
  if (/[\s"|]/.test(value)) {
    return `@"${value.replaceAll('"', '')}"`
  }
  return `@${value}`
}

export function readActiveAtToken(
  value: string,
): { start: number; text: string } | null {
  const match = /(^|[\s|])@(?:"([^"]*)|([^\s@|"]*))$/.exec(value)
  if (!match || match.index == null) return null
  const lead = match[1] ?? ''
  return {
    start: match.index + lead.length,
    text: match[2] ?? match[3] ?? '',
  }
}

export function dropIncompleteAtToken(
  value: string,
  isComplete: (token: string) => boolean,
): string {
  const active = readActiveAtToken(value)
  if (!active || !active.text || isComplete(active.text)) return value
  return value.slice(0, active.start).trimEnd()
}

export function replaceActiveAtToken(value: string, insertText: string): string {
  const active = readActiveAtToken(value)
  if (!active) {
    const spacer = value && !/\s$/.test(value) ? ' ' : ''
    return `${value}${spacer}${insertText} `
  }
  return `${value.slice(0, active.start)}${insertText} `
}

function scanSearchQuery(query: string): ScanPiece[] {
  const pieces: ScanPiece[] = []
  let index = 0
  let text = ''

  const flush = () => {
    if (text) {
      pieces.push({ kind: 'text', value: text })
      text = ''
    }
  }

  while (index < query.length) {
    const char = query[index]
    if (char === '|') {
      flush()
      pieces.push({ kind: 'or', value: '|' })
      index += 1
      continue
    }

    if (char === '@') {
      if (query[index + 1] === '"') {
        const end = query.indexOf('"', index + 2)
        if (end !== -1) {
          flush()
          const token = query.slice(index + 2, end).trim()
          if (token) pieces.push({ kind: 'at', value: token })
          index = end + 1
          continue
        }
        flush()
        const token = query.slice(index + 2).trim()
        if (token) pieces.push({ kind: 'at', value: token })
        break
      }

      const tokenMatch = query.slice(index + 1).match(/^[^\s|"]+/)
      if (tokenMatch?.[0]) {
        flush()
        pieces.push({ kind: 'at', value: tokenMatch[0] })
        index += 1 + tokenMatch[0].length
        continue
      }
    }

    if (char === '"') {
      const end = query.indexOf('"', index + 1)
      if (end !== -1 && end > index + 1) {
        flush()
        pieces.push({ kind: 'phrase', value: query.slice(index + 1, end) })
        index = end + 1
        continue
      }
    }

    text += char
    index += 1
  }

  flush()
  return pieces
}

export function parseSearchQuery(query: string): SearchQueryResult {
  const trimmed = query.trim()

  if (!trimmed) {
    return {
      exactPhrases: [],
      orGroups: [],
      orClauses: [],
      atTokens: [],
      hasContent: false,
    }
  }

  const exactPhrases: string[] = []
  const orClauses: SearchOrClause[] = []
  let terms: string[] = []
  let atTokens: string[] = []

  const flushGroup = () => {
    if (terms.length > 0 || atTokens.length > 0) {
      orClauses.push({ terms, atTokens })
    }
    terms = []
    atTokens = []
  }

  for (const piece of scanSearchQuery(trimmed)) {
    if (piece.kind === 'phrase') {
      exactPhrases.push(piece.value.toLowerCase())
      continue
    }
    if (piece.kind === 'or') {
      flushGroup()
      continue
    }
    if (piece.kind === 'at') {
      atTokens.push(piece.value)
      continue
    }
    for (const term of piece.value.split(/\s+/).filter((entry) => entry.length > 0)) {
      terms.push(term)
    }
  }
  flushGroup()

  const orGroups = orClauses
    .map((clause) => clause.terms)
    .filter((group) => group.length > 0)
  const flatAtTokens = orClauses.flatMap((clause) => clause.atTokens)

  return {
    exactPhrases,
    orGroups,
    orClauses,
    atTokens: flatAtTokens,
    hasContent: exactPhrases.length > 0 || orClauses.length > 0,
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
    return parsed.exactPhrases.length > 0 || parsed.atTokens.length > 0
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
