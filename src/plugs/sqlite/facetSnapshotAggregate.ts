import { ABYSS_USABLE_ON_TYPES } from '../../atoms/abyssUsableOn.ts'
import type { CatalogFacetSnapshot } from '../../atoms/catalogFacets.ts'
import type { FacetDimension } from '../../atoms/catalogFacets.ts'
import type { CharacterFilter, ItemQuery } from '../../atoms/catalogQuery.ts'
import { isNoSlotSubcategoryFilter } from '../../molecules/catalog/catalogNavigationState.ts'
import { normalizeTaxonomySubcategory } from '../../molecules/catalog/taxonomyNormalization.ts'
import {
  acquisitionMatches,
  buildCatalogFilterSql,
  catalogFilterFromSql,
  dlcMatches,
  questMatches,
} from './catalogFilterSql.ts'
import type { SqlFragment } from './searchSql.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'

interface FacetRow {
  id: string
  category: string
  subcategory: string
  rarity: string
  isDlc: boolean
  isQuest: boolean
  acquisitionStatus: string | null
  usableCharacters: string[]
  usableOn: string[]
  metricKeys: string[]
}

function rarityKey(raw: string | null): string {
  return raw == null || raw === '' ? '' : raw
}

function characterMatches(filter: CharacterFilter, usableCharacters: string[]): boolean {
  if (filter === 'all') return true
  if (filter === 'unrestricted') return usableCharacters.length === 0
  return usableCharacters.length === 0 || usableCharacters.includes(filter)
}

function rowMatches(
  row: FacetRow,
  query: ItemQuery,
  exclude: FacetDimension | 'total',
): boolean {
  if (exclude !== 'category' && query.category !== 'all' && row.category !== query.category) {
    return false
  }
  if (exclude !== 'subcategory' && query.subcategory !== 'all') {
    const rowKey = normalizeTaxonomySubcategory(row.subcategory)
    if (isNoSlotSubcategoryFilter(query.subcategory)) {
      if (rowKey !== '') return false
    } else if (rowKey !== query.subcategory) {
      return false
    }
  }
  if (exclude !== 'rarity') {
    if (query.rarity === 'unrated') {
      if (row.rarity !== '') return false
    } else if (query.rarity !== 'all' && row.rarity !== query.rarity) {
      return false
    }
  }
  if (exclude !== 'character' && !characterMatches(query.character, row.usableCharacters)) {
    return false
  }
  if (exclude !== 'usableOn' && query.usableOn !== 'all') {
    if (!row.usableOn.includes(query.usableOn)) return false
  }
  if (exclude !== 'dlc' && !dlcMatches(query.dlc, row.isDlc)) {
    return false
  }
  if (exclude !== 'quest' && !questMatches(query.quest, row.isQuest)) {
    return false
  }
  if (
    exclude !== 'acquisitionStatus' &&
    !acquisitionMatches(query.acquisitionStatus, row.acquisitionStatus)
  ) {
    return false
  }
  return true
}

function increment(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1)
}

export function queryFacetSnapshotAggregated(
  db: SqlClient,
  query: ItemQuery,
  searchText: string,
  searchClause?: SqlFragment | null,
): CatalogFacetSnapshot {
  const neutralQuery: ItemQuery = {
    ...query,
    category: 'all',
    subcategory: 'all',
    rarity: 'all',
    character: 'all',
    dlc: 'all',
    quest: 'all',
    acquisitionStatus: 'all',
    usableOn: 'all',
  }
  const searchFilter = buildCatalogFilterSql(neutralQuery, { searchText, searchClause })
  const from = catalogFilterFromSql(searchFilter)
  const params = searchFilter.params

  const baseRows = db.all<{
    id: string
    category: string
    subcategory: string
    rarity: string | null
    is_dlc: number
    is_quest_reward: number
    acquisition_status: string | null
    usable_csv: string | null
    usable_on_csv: string | null
  }>(
    `SELECT DISTINCT i.id, i.category, i.subcategory, i.rarity, i.is_dlc, i.is_quest_reward,
            p.acquisition_status,
            (
              SELECT GROUP_CONCAT(character, ',')
              FROM (
                SELECT character
                FROM item_usable_by
                WHERE item_id = i.id
                ORDER BY character
              )
            ) AS usable_csv,
            (
              SELECT GROUP_CONCAT(equipment_type, ',')
              FROM (
                SELECT equipment_type
                FROM item_usable_on
                WHERE item_id = i.id
                ORDER BY equipment_type
              )
            ) AS usable_on_csv
     ${from}`,
    params,
  )

  if (baseRows.length === 0) {
    return {
      counts: {
        category: new Map(),
        subcategory: new Map(),
        rarity: new Map(),
        metric: new Map(),
        character: new Map(),
        usableOn: new Map(),
        dlc: new Map(),
        quest: new Map(),
        acquisitionStatus: new Map(),
      },
      totalMatching: 0,
    }
  }

  const ids = baseRows.map((row) => row.id)
  const metricByItem = new Map<string, string[]>()
  const metricChunkSize = 400
  for (let offset = 0; offset < ids.length; offset += metricChunkSize) {
    const chunk = ids.slice(offset, offset + metricChunkSize)
    const placeholders = chunk.map(() => '?').join(',')
    const metricRows = db.all<{ item_id: string; metric_key: string }>(
      `SELECT item_id, metric_key FROM item_metrics WHERE item_id IN (${placeholders})`,
      chunk as SqlValue[],
    )
    for (const row of metricRows) {
      const list = metricByItem.get(row.item_id) ?? []
      list.push(row.metric_key)
      metricByItem.set(row.item_id, list)
    }
  }

  const rows: FacetRow[] = baseRows.map((row) => ({
    id: row.id,
    category: row.category,
    subcategory: row.subcategory,
    rarity: rarityKey(row.rarity),
    isDlc: Boolean(row.is_dlc),
    isQuest: Boolean(row.is_quest_reward),
    acquisitionStatus: row.acquisition_status,
    usableCharacters: row.usable_csv ? row.usable_csv.split(',') : [],
    usableOn: row.usable_on_csv ? row.usable_on_csv.split(',') : [],
    metricKeys: metricByItem.get(row.id) ?? [],
  }))

  const category = new Map<string, number>()
  const subcategory = new Map<string, number>()
  const rarity = new Map<string, number>()
  const acquisitionStatus = new Map<string, number>()
  const metric = new Map<string, number>()
  const character = new Map<string, number>()
  const usableOn = new Map<string, number>()
  const dlc = new Map<'dlc' | 'base', number>()
  const quest = new Map<'quest' | 'other', number>()
  let totalMatching = 0

  for (const row of rows) {
    if (rowMatches(row, query, 'total')) totalMatching += 1

    if (rowMatches(row, query, 'category')) increment(category, row.category)
    if (rowMatches(row, query, 'subcategory')) {
      increment(subcategory, normalizeTaxonomySubcategory(row.subcategory))
    }
    if (rowMatches(row, query, 'rarity')) increment(rarity, row.rarity)
    if (rowMatches(row, query, 'acquisitionStatus')) {
      const key = row.acquisitionStatus ?? ''
      increment(acquisitionStatus, key)
    }
    if (rowMatches(row, query, 'metric')) {
      for (const key of row.metricKeys) increment(metric, key)
    }
    if (rowMatches(row, query, 'dlc')) {
      increment(dlc, row.isDlc ? 'dlc' : 'base')
    }
    if (rowMatches(row, query, 'quest')) {
      increment(quest, row.isQuest ? 'quest' : 'other')
    }
  }

  for (const name of ['Kliff', 'Damiane', 'Oongka'] as const) {
    let count = 0
    const narrowed = { ...query, character: name as CharacterFilter }
    for (const row of rows) {
      if (rowMatches(row, narrowed, 'character')) count += 1
    }
    if (count > 0) character.set(name, count)
  }
  {
    let unrestricted = 0
    const narrowed = { ...query, character: 'unrestricted' as CharacterFilter }
    for (const row of rows) {
      if (rowMatches(row, narrowed, 'character')) unrestricted += 1
    }
    if (unrestricted > 0) character.set('__unrestricted__', unrestricted)
  }

  for (const equipment of ABYSS_USABLE_ON_TYPES) {
    let count = 0
    const narrowed = { ...query, usableOn: equipment }
    for (const row of rows) {
      if (rowMatches(row, narrowed, 'total')) count += 1
    }
    if (count > 0) usableOn.set(equipment, count)
  }

  return {
    counts: {
      category,
      subcategory,
      rarity,
      metric,
      character,
      usableOn,
      dlc,
      quest,
      acquisitionStatus,
    },
    totalMatching,
  }
}