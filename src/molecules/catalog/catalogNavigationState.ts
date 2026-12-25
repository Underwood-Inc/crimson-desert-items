import type { DrillPath } from '../../atoms/catalogList.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import { normalizeTaxonomySubcategory } from './taxonomyNormalization.ts'
import { EMPTY_DRILL } from './queryItems.ts'

/** Query.subcategory value filtering null/empty/unslotted items (UI: “No slot”). */
export const NO_SLOT_SUBCATEGORY = '__no_slot__'

export const NO_SLOT_URL_TOKEN = '__no_slot__'

export function isNoSlotSubcategoryFilter(value: string): boolean {
  return value === NO_SLOT_SUBCATEGORY
}

export function slotKeyToSubcategoryFilter(slotKey: string | null): string {
  if (slotKey === null) return 'all'
  if (slotKey === '') return NO_SLOT_SUBCATEGORY
  return slotKey
}

export function subcategoryFilterToSlotKey(subcategory: string): string | null {
  if (subcategory === 'all') return null
  if (subcategory === NO_SLOT_SUBCATEGORY) return ''
  return subcategory
}

export function normalizeDrillPath(drill: DrillPath): DrillPath {
  return {
    category: drill.category || null,
    slot: drill.slot ?? null,
    itemType: drill.itemType ?? null,
  }
}

export function queryPatchFromDrill(drill: DrillPath): Partial<ItemQuery> {
  const normalized = normalizeDrillPath(drill)
  if (!normalized.category) {
    return { category: 'all', subcategory: 'all' }
  }
  return {
    category: normalized.category,
    subcategory:
      normalized.slot === null ? 'all' : slotKeyToSubcategoryFilter(normalized.slot),
  }
}

/** Breadcrumb + group navigation context: drill card path takes precedence over dropdown-only filters. */
export function effectiveNavigationDrill(query: ItemQuery, drill: DrillPath): DrillPath {
  const normalized = normalizeDrillPath(drill)
  if (normalized.category) return normalized
  if (query.category === 'all') return EMPTY_DRILL
  const slot = subcategoryFilterToSlotKey(query.subcategory)
  return {
    category: query.category,
    slot: query.subcategory === 'all' ? null : slot,
    itemType: null,
  }
}

export function itemSubcategoryMatchesFilter(
  subcategory: string | null | undefined,
  filter: string,
): boolean {
  if (filter === 'all') return true
  const key = normalizeTaxonomySubcategory(subcategory ?? null)
  if (filter === NO_SLOT_SUBCATEGORY) return key === ''
  return key === filter
}

export function serializeDrillSlotForUrl(slot: string | null): string | null {
  if (slot === null) return null
  if (slot === '') return NO_SLOT_URL_TOKEN
  return slot
}

export function parseDrillSlotFromUrl(raw: string | null): string | null {
  if (raw == null) return null
  if (raw === NO_SLOT_URL_TOKEN) return ''
  return raw
}