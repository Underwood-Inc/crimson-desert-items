import type { DrillPath } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import {
  NO_SLOT_SUBCATEGORY,
  NO_SLOT_URL_TOKEN,
  parseDrillSlotFromUrl,
  queryPatchFromDrill,
  serializeDrillSlotForUrl,
} from './catalogNavigationState.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from './queryItems.ts'

export interface CatalogRestoreSnapshot {
  query: ItemQuery
  drill: DrillPath
  scrollY: number
  searchDraft: string
}

const CATALOG_PARAM_KEYS = [
  'search',
  'category',
  'subcategory',
  'rarity',
  'usableOn',
  'character',
  'dlc',
  'quest',
  'acquisitionStatus',
  'metricKey',
  'valueSource',
  'sortKey',
  'sortDirection',
  'bestInSlot',
  'groupBySlot',
  'drillCategory',
  'drillSlot',
  'drillItemType',
] as const

function readFlag(value: string | null): boolean {
  return value === '1' || value === 'true'
}

export function parseItemIdFromLocation(hash: string, search: string): string | null {
  const hashBody = hash.replace(/^#/, '').trim()
  if (hashBody.startsWith('item=')) {
    return new URLSearchParams(hashBody).get('item')
  }
  const routeMatch = hashBody.match(/^\/item\/([^/?&#]+)/)
  if (routeMatch?.[1]) return decodeURIComponent(routeMatch[1])
  return new URLSearchParams(search).get('item')
}

export function buildItemLocationHash(itemId: string): string {
  return `#item=${encodeURIComponent(itemId)}`
}

export function buildCatalogLocationHash(snapshot: CatalogRestoreSnapshot): string {
  const params = new URLSearchParams()
  const q = snapshot.query
  if (q.search.trim()) params.set('search', q.search)
  if (q.category !== DEFAULT_QUERY.category) params.set('category', q.category)
  if (q.subcategory !== DEFAULT_QUERY.subcategory) params.set('subcategory', q.subcategory)
  if (q.rarity !== DEFAULT_QUERY.rarity) params.set('rarity', q.rarity)
  if (q.usableOn !== DEFAULT_QUERY.usableOn) params.set('usableOn', q.usableOn)
  if (q.character !== DEFAULT_QUERY.character) params.set('character', q.character)
  if (q.dlc !== DEFAULT_QUERY.dlc) params.set('dlc', q.dlc)
  if (q.quest !== DEFAULT_QUERY.quest) params.set('quest', q.quest)
  if (q.acquisitionStatus !== DEFAULT_QUERY.acquisitionStatus) {
    params.set('acquisitionStatus', q.acquisitionStatus)
  }
  if (q.metricKey) params.set('metricKey', q.metricKey)
  if (q.valueSource !== DEFAULT_QUERY.valueSource) params.set('valueSource', q.valueSource)
  if (q.sortKey !== DEFAULT_QUERY.sortKey) params.set('sortKey', String(q.sortKey))
  if (q.sortDirection !== DEFAULT_QUERY.sortDirection) params.set('sortDirection', q.sortDirection)
  if (q.bestInSlot) params.set('bestInSlot', '1')
  if (!q.groupBySlot) params.set('groupBySlot', '0')
  if (snapshot.drill.category) params.set('drillCategory', snapshot.drill.category)
  const drillSlot = serializeDrillSlotForUrl(snapshot.drill.slot)
  if (drillSlot !== null) params.set('drillSlot', drillSlot)
  if (snapshot.drill.itemType) params.set('drillItemType', snapshot.drill.itemType)
  if (snapshot.scrollY > 0) params.set('scrollY', String(Math.round(snapshot.scrollY)))
  const encoded = params.toString()
  return encoded ? `#catalog?${encoded}` : ''
}

export function parseCatalogRestoreFromLocation(hash: string): CatalogRestoreSnapshot | null {
  const hashBody = hash.replace(/^#/, '').trim()
  if (!hashBody.startsWith('catalog')) return null
  const queryPart = hashBody.includes('?') ? hashBody.slice(hashBody.indexOf('?') + 1) : ''
  const params = new URLSearchParams(queryPart)
  if ([...params.keys()].length === 0) return null

  const query: ItemQuery = { ...DEFAULT_QUERY }
  if (params.has('search')) query.search = params.get('search') ?? ''
  if (params.has('category')) query.category = params.get('category') ?? DEFAULT_QUERY.category
  if (params.has('subcategory')) query.subcategory = params.get('subcategory') ?? DEFAULT_QUERY.subcategory
  if (params.has('rarity')) query.rarity = params.get('rarity') ?? DEFAULT_QUERY.rarity
  if (params.has('usableOn')) query.usableOn = params.get('usableOn') ?? DEFAULT_QUERY.usableOn
  if (params.has('character')) {
    query.character = (params.get('character') ?? 'all') as ItemQuery['character']
  }
  if (params.has('dlc')) query.dlc = (params.get('dlc') ?? 'all') as ItemQuery['dlc']
  if (params.has('quest')) query.quest = (params.get('quest') ?? 'all') as ItemQuery['quest']
  if (params.has('acquisitionStatus')) {
    query.acquisitionStatus = (params.get('acquisitionStatus') ?? 'all') as ItemQuery['acquisitionStatus']
  }
  if (params.has('metricKey')) query.metricKey = params.get('metricKey') ?? ''
  if (params.has('valueSource')) {
    query.valueSource = (params.get('valueSource') ?? 'max') as ItemQuery['valueSource']
  }
  if (params.has('sortKey')) query.sortKey = params.get('sortKey') ?? DEFAULT_QUERY.sortKey
  if (params.has('sortDirection')) {
    query.sortDirection = (params.get('sortDirection') ?? 'asc') as ItemQuery['sortDirection']
  }
  if (params.has('bestInSlot')) query.bestInSlot = readFlag(params.get('bestInSlot'))
  if (params.has('groupBySlot')) query.groupBySlot = params.get('groupBySlot') !== '0'

  const drillSlotRaw = params.get('drillSlot')
  const drill: DrillPath = {
    category: params.get('drillCategory'),
    slot: drillSlotRaw != null ? parseDrillSlotFromUrl(drillSlotRaw) : null,
    itemType: params.get('drillItemType'),
  }
  if (drill.category) {
    const patch = queryPatchFromDrill(drill)
    if (query.category === 'all' && patch.category) {
      query.category = patch.category
    }
    if (drill.slot !== null && patch.subcategory && patch.subcategory !== 'all') {
      query.subcategory = patch.subcategory
    }
  }
  if (query.subcategory === NO_SLOT_SUBCATEGORY || query.subcategory === NO_SLOT_URL_TOKEN) {
    query.subcategory = NO_SLOT_SUBCATEGORY
  }
  const scrollY = Number(params.get('scrollY') ?? '0')
  return {
    query,
    drill,
    scrollY: Number.isFinite(scrollY) ? scrollY : 0,
    searchDraft: query.search,
  }
}

export function snapshotFromHistoryState(state: unknown): CatalogRestoreSnapshot | null {
  if (state == null || typeof state !== 'object') return null
  const candidate = (state as { catalogRestore?: CatalogRestoreSnapshot }).catalogRestore
  if (!candidate?.query) return null
  return {
    query: { ...DEFAULT_QUERY, ...candidate.query },
    drill: { ...EMPTY_DRILL, ...candidate.drill },
    scrollY: candidate.scrollY ?? 0,
    searchDraft: candidate.searchDraft ?? candidate.query.search ?? '',
  }
}

export function catalogParamKeysForTests(): readonly string[] {
  return CATALOG_PARAM_KEYS
}