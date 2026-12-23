import { parseSearchQuery } from '../search/parseSearchQuery.ts'
import type { SqlValue } from './sqlClient.ts'

export interface SqlFragment {
  sql: string
  params: SqlValue[]
}

const ITEM_TEXT = `lower(
  i.id || ' ' || i.name || ' ' || i.category || ' ' ||
  ifnull(i.subcategory, '') || ' ' || ifnull(i.rarity, '') || ' ' ||
  ifnull(i.tier, '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(u.character, ' ') FROM item_usable_by u WHERE u.item_id = i.id), '')
)`

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')
}

function escapeFtsPhrase(value: string): string {
  return value.replaceAll('"', '""')
}

function ftsToken(term: string): string | null {
  const normalized = term.toLowerCase().trim()
  if (!normalized) return null
  if (normalized.endsWith('*') && normalized.length > 1) {
    const prefix = normalized.slice(0, -1).replace(/[^a-z0-9]+/gi, '')
    return prefix ? `${prefix}*` : null
  }
  const cleaned = normalized.replace(/[^a-z0-9]+/gi, ' ').trim()
  if (!cleaned) return null
  return cleaned
    .split(/\s+/)
    .map((part) => `"${escapeFtsPhrase(part)}"`)
    .join(' ')
}

function likeTerm(term: string): SqlFragment {
  const normalized = term.toLowerCase()
  if (normalized.endsWith('*') && normalized.length > 1) {
    const prefix = escapeLike(normalized.slice(0, -1))
    return {
      sql: `(' ' || ${ITEM_TEXT} || ' ') LIKE ? ESCAPE '\\'`,
      params: [`% ${prefix}%`],
    }
  }
  return {
    sql: `${ITEM_TEXT} LIKE ? ESCAPE '\\'`,
    params: [`%${escapeLike(normalized)}%`],
  }
}

function likePhrase(phrase: string): SqlFragment {
  return {
    sql: `${ITEM_TEXT} LIKE ? ESCAPE '\\'`,
    params: [`%${escapeLike(phrase.toLowerCase())}%`],
  }
}

export function compileFtsQuery(query: string): string | null {
  const parsed = parseSearchQuery(query)
  if (!parsed.hasContent) return null

  const parts: string[] = []
  for (const phrase of parsed.exactPhrases) {
    parts.push(`"${escapeFtsPhrase(phrase)}"`)
  }

  if (parsed.orGroups.length > 0) {
    const groups = parsed.orGroups
      .map((group) => {
        const tokens = group.map(ftsToken).filter((token): token is string => Boolean(token))
        if (tokens.length === 0) return null
        return tokens.length === 1 ? tokens[0] : `(${tokens.join(' AND ')})`
      })
      .filter((group): group is string => Boolean(group))

    if (groups.length === 1 && groups[0]) {
      parts.push(groups[0])
    } else if (groups.length > 1) {
      parts.push(`(${groups.join(' OR ')})`)
    }
  }

  return parts.length > 0 ? parts.join(' AND ') : null
}

export function buildSearchClause(query: string): SqlFragment | null {
  const parsed = parseSearchQuery(query)
  if (!parsed.hasContent) return null

  const likeParts: string[] = []
  const likeParams: SqlValue[] = []

  for (const phrase of parsed.exactPhrases) {
    const fragment = likePhrase(phrase)
    likeParts.push(fragment.sql)
    likeParams.push(...fragment.params)
  }

  if (parsed.orGroups.length > 0) {
    const groups = parsed.orGroups.map((group) => {
      const termSql: string[] = []
      for (const term of group) {
        const fragment = likeTerm(term)
        termSql.push(fragment.sql)
        likeParams.push(...fragment.params)
      }
      return `(${termSql.join(' AND ')})`
    })
    likeParts.push(`(${groups.join(' OR ')})`)
  }

  const likeSql = likeParts.length > 0 ? likeParts.join(' AND ') : '1 = 0'
  const ftsQuery = compileFtsQuery(query)

  if (!ftsQuery) {
    return { sql: `(${likeSql})`, params: likeParams }
  }

  return {
    sql: `(
      i.id IN (SELECT item_id FROM item_search WHERE item_search MATCH ?)
      OR (${likeSql})
    )`,
    params: [ftsQuery, ...likeParams],
  }
}
