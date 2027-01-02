import type { AcquisitionStatusFilter, CharacterFilter, DlcFilter, ItemQuery, QuestFilter } from '../../atoms/catalogQuery.ts'
import type { FacetDimension } from '../../atoms/catalogFacets.ts'
import { isNoSlotSubcategoryFilter } from '../../molecules/catalog/catalogNavigationState.ts'
import { SCRAPED_SUBCATEGORY_BADGES } from '../../molecules/catalog/taxonomyNormalization.ts'
import { buildSearchClause, type FuzzySearchAssist, type SqlFragment } from './searchSql.ts'
import type { SqlValue } from './sqlClient.ts'

export interface CatalogFilterSql {
  whereSql: string
  params: SqlValue[]
  needsPetJoin: boolean
}

function pushCharacterFilter(
  where: string[],
  params: SqlValue[],
  character: CharacterFilter,
): void {
  if (character === 'unrestricted') {
    where.push('NOT EXISTS (SELECT 1 FROM item_usable_by u WHERE u.item_id = i.id)')
  } else if (character !== 'all') {
    where.push(`(
      NOT EXISTS (SELECT 1 FROM item_usable_by u WHERE u.item_id = i.id)
      OR EXISTS (
        SELECT 1 FROM item_usable_by u
        WHERE u.item_id = i.id AND u.character = ?
      )
    )`)
    params.push(character)
  }
}

function pushRarityFilter(where: string[], params: SqlValue[], rarity: string): void {
  if (rarity === 'unrated') {
    where.push('(i.rarity IS NULL OR i.rarity = \'\')')
  } else if (rarity !== 'all') {
    where.push('i.rarity = ?')
    params.push(rarity)
  }
}

export function buildCatalogFilterSql(
  query: ItemQuery,
  options: {
    exclude?: FacetDimension[]
    searchText?: string
    searchClause?: SqlFragment | null
    fuzzyAssist?: FuzzySearchAssist
  } = {},
): CatalogFilterSql {
  const exclude = new Set(options.exclude ?? [])
  const where: string[] = []
  const params: SqlValue[] = []
  let needsPetJoin = false

  if (!exclude.has('category') && query.category !== 'all') {
    where.push('i.category = ?')
    params.push(query.category)
  }
  if (!exclude.has('subcategory') && query.subcategory !== 'all') {
    if (isNoSlotSubcategoryFilter(query.subcategory)) {
      const badges = [...SCRAPED_SUBCATEGORY_BADGES]
      const badgePlaceholders = badges.map(() => '?').join(', ')
      where.push(
        `(i.subcategory IS NULL OR TRIM(i.subcategory) = '' OR i.subcategory IN (${badgePlaceholders}))`,
      )
      params.push(...badges)
    } else {
      where.push('i.subcategory = ?')
      params.push(query.subcategory)
    }
  }
  if (!exclude.has('rarity')) {
    pushRarityFilter(where, params, query.rarity)
  }
  if (!exclude.has('character')) {
    pushCharacterFilter(where, params, query.character)
  }
  if (!exclude.has('usableOn') && query.usableOn !== 'all') {
    where.push(`EXISTS (
      SELECT 1 FROM item_usable_on uo
      WHERE uo.item_id = i.id AND uo.equipment_type = ?
    )`)
    params.push(query.usableOn)
  }
  if (!exclude.has('dlc')) {
    if (query.dlc === 'dlc') where.push('i.is_dlc = 1')
    if (query.dlc === 'base') where.push('i.is_dlc = 0')
  }
  if (!exclude.has('quest')) {
    if (query.quest === 'quest') where.push('i.is_quest_reward = 1')
    if (query.quest === 'other') where.push('i.is_quest_reward = 0')
  }
  if (!exclude.has('acquisitionStatus') && query.acquisitionStatus !== 'all') {
    where.push('p.acquisition_status = ?')
    params.push(query.acquisitionStatus)
    needsPetJoin = true
  }

  const searchText = options.searchText ?? query.search
  const search =
    options.searchClause !== undefined
      ? options.searchClause
      : buildSearchClause(searchText, options.fuzzyAssist)
  if (search) {
    where.push(search.sql)
    params.push(...search.params)
  }

  return {
    whereSql: where.length > 0 ? where.join(' AND ') : '',
    params,
    needsPetJoin,
  }
}

export function catalogFilterFromSql(fragment: CatalogFilterSql): string {
  const where = fragment.whereSql ? `WHERE ${fragment.whereSql}` : ''
  return `FROM items i LEFT JOIN pet_mount_acquisition p ON p.item_id = i.id ${where}`.trim()
}

export function dlcMatches(query: DlcFilter, isDlc: boolean): boolean {
  if (query === 'all') return true
  if (query === 'dlc') return isDlc
  return !isDlc
}

export function questMatches(query: QuestFilter, isQuest: boolean): boolean {
  if (query === 'all') return true
  if (query === 'quest') return isQuest
  return !isQuest
}

export function acquisitionMatches(
  query: AcquisitionStatusFilter,
  status: string | null,
): boolean {
  if (query === 'all') return true
  return status === query
}