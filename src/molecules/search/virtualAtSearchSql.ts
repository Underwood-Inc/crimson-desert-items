import {
  resolveCategoryAtAlias,
  resolveVirtualAtTag,
} from './searchAtTaxonomy.ts'
import { normalizeAtToken } from './parseSearchQuery.ts'
import type { SqlFragment } from '../../plugs/sqlite/sqlClient.ts'

/** SQL for virtual @-tags and category aliases (called before generic facet SQL). */
export function virtualAtTokenSql(token: string): SqlFragment | null {
  const normalized = normalizeAtToken(token)
  if (!normalized) return null

  const virtual = resolveVirtualAtTag(normalized)
  if (virtual) {
    switch (virtual.key) {
      case 'fish':
        return { sql: `i.subcategory = 'Fish'`, params: [] }
      case 'fishing':
        return {
          sql: `(i.category = 'tools' AND i.subcategory = 'Fishing Rod')`,
          params: [],
        }
      case 'food':
        return {
          sql: `(
            i.category = 'consumables'
            AND (
              i.subcategory IS NULL OR i.subcategory = '' OR i.subcategory = 'NEW'
            )
          )`,
          params: [],
        }
      case 'potion':
        return {
          sql: `(i.category = 'consumables' AND i.subcategory = 'Alchemy')`,
          params: [],
        }
      case 'recipe':
        return { sql: `lower(i.name) LIKE 'recipe:%'`, params: [] }
      case 'blueprint':
        return { sql: `lower(i.name) LIKE 'blueprint:%'`, params: [] }
      case 'quest':
        return { sql: `i.is_quest_reward = 1`, params: [] }
      default:
        return null
    }
  }

  const categoryKey = resolveCategoryAtAlias(normalized)
  if (categoryKey) {
    return { sql: `i.category = ?`, params: [categoryKey] }
  }

  return null
}