import {
  resolveFuzzyNameWordsForTerm,
  type FuzzyTermAssist,
  type FuzzyTermUsage,
} from '../../molecules/search/nameWordFuzzy.ts'
import { normalizeAtToken, parseSearchQuery } from '../../molecules/search/parseSearchQuery.ts'
import { virtualAtTokenSql } from '../../molecules/search/virtualAtSearchSql.ts'
import type { SqlFragment, SqlValue } from './sqlClient.ts'

export type { SqlFragment } from './sqlClient.ts'

export type FuzzySearchAssist = FuzzyTermAssist
export type { FuzzyTermUsage }

export interface CompiledSearch {
  clause: SqlFragment | null
  fuzzyTermsUsed: FuzzyTermUsage[]
}

const ITEM_TEXT = `lower(
  i.id || ' ' || i.name || ' ' || i.category || ' ' ||
  ifnull(i.subcategory, '') || ' ' || ifnull(i.rarity, '') || ' ' ||
  ifnull(i.tier, '') || ' ' || ifnull(i.summary, '') || ' ' || ifnull(i.description, '') || ' ' ||
  ifnull(i.buy_price, '') || ' ' || ifnull(i.sell_price, '') || ' ' ||
  ifnull(i.source_label, '') || ' ' || ifnull(i.variant_of, '') || ' ' || ifnull(i.icon, '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(d.description, ' ') FROM item_descriptions d WHERE d.item_id = i.id), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(ifnull(s.title, '') || ' ' || ifnull(s.lines_json, '') || ' ' || ifnull(s.tables_json, '') || ' ' || ifnull(s.links_json, ''), ' ')
    FROM item_sections s WHERE s.item_id = i.id
  ), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(w.section_type || ' ' || w.text, ' ') FROM item_walkthroughs w WHERE w.item_id = i.id), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(v.lines_json || ' ' || ifnull(v.tables_json, '') || ' ' || ifnull(v.links_json, ''), ' ') FROM item_vendors_full v WHERE v.item_id = i.id), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(q.lines_json || ' ' || ifnull(q.tables_json, '') || ' ' || ifnull(q.links_json, ''), ' ') FROM item_quest_rewards_full q WHERE q.item_id = i.id), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(c.group_name || ' ' || c.alternatives_text, ' ') FROM item_crafting_alternatives c WHERE c.item_id = i.id), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(ifnull(r.level, '') || ' ' || r.alt_label || ' ' || r.material_name || ' ' || ifnull(r.quantity, ''), ' ') FROM item_refinement_alternatives r WHERE r.item_id = i.id), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(
      ifnull(pma.location_text, '') || ' ' || ifnull(pma.acquisition_text, '') || ' ' || ifnull(pma.taming_method, '') || ' ' || ifnull(pma.acquisition_status, ''),
      ' '
    )
    FROM pet_mount_acquisition pma WHERE pma.item_id = i.id
  ), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(u.character, ' ') FROM item_usable_by u WHERE u.item_id = i.id), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(e.name || ' ' || ifnull(e.category, ''), ' ')
    FROM item_effects e WHERE e.item_id = i.id
  ), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(m.key || ' ' || m.label || ' ' || m.unit || ' ' || m.metric_group, ' ')
    FROM item_metrics im
    JOIN metrics m ON m.key = im.metric_key
    WHERE im.item_id = i.id
  ), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(ifnull(p.name, '') || ' ' || ifnull(p.effect, ''), ' ')
    FROM abyss_preslotted p WHERE p.item_id = i.id
  ), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(rs.stat_key, ' ') FROM refinement_stats rs WHERE rs.item_id = i.id), '') || ' ' ||
  ifnull((SELECT GROUP_CONCAT(rm.name, ' ') FROM refinement_materials rm WHERE rm.item_id = i.id), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(
      a.type || ' ' || ifnull(a.summary, '') || ' ' || ifnull(a.station, '') || ' ' || ifnull(a.blueprint, ''),
      ' '
    )
    FROM acquisitions a WHERE a.item_id = i.id
  ), '') || ' ' ||
  ifnull((
    SELECT GROUP_CONCAT(
      d.kind || ' ' || ifnull(d.name, '') || ' ' || ifnull(d.detail, '') || ' ' ||
      ifnull(d.rate, '') || ' ' || ifnull(d.chance, ''),
      ' '
    )
    FROM acquisitions a
    JOIN acquisition_details d ON d.acquisition_id = a.id
    WHERE a.item_id = i.id
  ), '')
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

function normalizedColumn(column: string): string {
  return `lower(replace(replace(replace(replace(replace(replace(ifnull(${column}, ''), ' ', ''), '-', ''), '_', ''), '.', ''), '''', ''), '"', ''))`
}

function atTokenSql(token: string): SqlFragment {
  const resolved = virtualAtTokenSql(token)
  if (resolved) return resolved

  const normalized = normalizeAtToken(token)
  if (!normalized) {
    return { sql: '1 = 0', params: [] }
  }
  const category = normalizedColumn('i.category')
  const subcategory = normalizedColumn('i.subcategory')
  const rarity = normalizedColumn('i.rarity')
  const tier = normalizedColumn('i.tier')
  const character = normalizedColumn('u.character')
  const metricKey = normalizedColumn('m.key')
  const metricLabel = normalizedColumn('m.label')

  return {
    sql: `(
      i.category = ? COLLATE NOCASE
      OR i.subcategory = ? COLLATE NOCASE
      OR i.rarity = ? COLLATE NOCASE
      OR i.tier = ? COLLATE NOCASE
      OR ${category} = ?
      OR ${subcategory} = ?
      OR ${rarity} = ?
      OR ${tier} = ?
      OR EXISTS (
        SELECT 1 FROM item_usable_by u
        WHERE u.item_id = i.id
          AND (u.character = ? COLLATE NOCASE OR ${character} = ?)
      )
      OR EXISTS (
        SELECT 1 FROM item_metrics im
        JOIN metrics m ON m.key = im.metric_key
        WHERE im.item_id = i.id
          AND (
            m.key = ? COLLATE NOCASE
            OR m.label = ? COLLATE NOCASE
            OR ${metricKey} = ?
            OR ${metricLabel} = ?
          )
      )
    )`,
    params: [
      token,
      token,
      token,
      token,
      normalized,
      normalized,
      normalized,
      normalized,
      token,
      normalized,
      token,
      token,
      normalized,
      normalized,
    ],
  }
}

function compileTermsFts(terms: string[]): string | null {
  const tokens = terms.map(ftsToken).filter((token): token is string => Boolean(token))
  if (tokens.length === 0) return null
  return tokens.length === 1 ? tokens[0]! : `(${tokens.join(' AND ')})`
}

function nameWordLike(word: string): SqlFragment {
  return {
    sql: `lower(i.name) LIKE ? ESCAPE '\\'`,
    params: [`%${escapeLike(word.toLowerCase())}%`],
  }
}

function likeTermWithFuzzy(term: string, assist?: FuzzySearchAssist): SqlFragment {
  const exact = likeTerm(term)
  if (!assist) return exact
  const fuzzyWords = resolveFuzzyNameWordsForTerm(term, assist)
  if (fuzzyWords.length === 0) return exact
  const nameParts = fuzzyWords.map((word) => nameWordLike(word))
  const sqlParts = [exact.sql, ...nameParts.map((part) => part.sql)]
  return {
    sql: `(${sqlParts.join(' OR ')})`,
    params: [...exact.params, ...nameParts.flatMap((part) => part.params)],
  }
}

function likeTerms(terms: string[], assist?: FuzzySearchAssist): SqlFragment {
  const parts: string[] = []
  const params: SqlValue[] = []
  for (const term of terms) {
    const fragment = likeTermWithFuzzy(term, assist)
    parts.push(fragment.sql)
    params.push(...fragment.params)
  }
  return {
    sql: parts.length === 1 ? parts[0]! : `(${parts.join(' AND ')})`,
    params,
  }
}

function collectFuzzyTermsUsed(query: string, assist?: FuzzySearchAssist): FuzzyTermUsage[] {
  if (!assist) return []
  const parsed = parseSearchQuery(query)
  const usages: FuzzyTermUsage[] = []
  const seen = new Set<string>()
  const consider = (term: string) => {
    const words = resolveFuzzyNameWordsForTerm(term, assist)
    if (words.length === 0) return
    const key = term.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    usages.push({ term, nameWords: words })
  }
  for (const group of parsed.orGroups) {
    for (const term of group) consider(term)
  }
  for (const clause of parsed.orClauses) {
    for (const term of clause.terms) consider(term)
  }
  return usages
}

export function compileSearchWithFuzzy(
  query: string,
  assist?: FuzzySearchAssist,
): CompiledSearch {
  return {
    clause: buildSearchClause(query, assist),
    fuzzyTermsUsed: collectFuzzyTermsUsed(query, assist),
  }
}

/** Single-term FTS/LIKE probe used to decide whether fuzzy expansion is needed. */
export function buildSingleTermTextSearch(term: string): SqlFragment | null {
  return buildTextSearchClause(term)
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
      .map((group) => compileTermsFts(group))
      .filter((group): group is string => Boolean(group))

    if (groups.length === 1 && groups[0]) {
      parts.push(groups[0])
    } else if (groups.length > 1) {
      parts.push(`(${groups.join(' OR ')})`)
    }
  }

  return parts.length > 0 ? parts.join(' AND ') : null
}

function buildTextSearchClause(query: string, assist?: FuzzySearchAssist): SqlFragment | null {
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
      const fragment = likeTerms(group, assist)
      likeParams.push(...fragment.params)
      return `(${fragment.sql})`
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

function buildAtSearchClause(query: string, assist?: FuzzySearchAssist): SqlFragment | null {
  const parsed = parseSearchQuery(query)
  if (!parsed.hasContent) return null

  const parts: string[] = []
  const params: SqlValue[] = []

  for (const phrase of parsed.exactPhrases) {
    const fragment = likePhrase(phrase)
    parts.push(fragment.sql)
    params.push(...fragment.params)
  }

  if (parsed.orClauses.length > 0) {
    const groups = parsed.orClauses.map((clause) => {
      const groupParts: string[] = []
      for (const token of clause.atTokens) {
        const fragment = atTokenSql(token)
        groupParts.push(fragment.sql)
        params.push(...fragment.params)
      }
      if (clause.terms.length > 0) {
        const like = likeTerms(clause.terms, assist)
        const fts = compileTermsFts(clause.terms)
        if (fts) {
          groupParts.push(`(
            i.id IN (SELECT item_id FROM item_search WHERE item_search MATCH ?)
            OR (${like.sql})
          )`)
          params.push(fts, ...like.params)
        } else {
          groupParts.push(like.sql)
          params.push(...like.params)
        }
      }
      return `(${groupParts.join(' AND ')})`
    })
    parts.push(`(${groups.join(' OR ')})`)
  }

  return {
    sql: `(${parts.join(' AND ')})`,
    params,
  }
}

export function buildSearchClause(query: string, assist?: FuzzySearchAssist): SqlFragment | null {
  const parsed = parseSearchQuery(query)
  if (!parsed.hasContent) return null
  if (parsed.atTokens.length > 0) {
    return buildAtSearchClause(query, assist)
  }
  return buildTextSearchClause(query, assist)
}
