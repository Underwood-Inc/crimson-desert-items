import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import { titleCase } from './categoryLabels.ts'

/** Mount / pet stat section heading when stored title and collection are empty. */
const DEFAULT_STAT_SECTION_HEADING = 'Stats'

const EFFECT_CATEGORY_LABELS: Record<string, string> = {
  sustain: 'Sustain',
  resistance: 'Resistance',
  immunity: 'Immunity',
  offense: 'Offense',
  utility: 'Utility',
  disguise: 'Disguise',
  skill: 'Skill',
  gathering_crafting: 'Gathering & crafting',
  mobility: 'Mobility',
  progression_economy: 'Progression economy',
}

const ACQUISITION_STATUS_LABELS: Record<string, string> = {
  specific_source: 'Specific source',
  generic_taming_only: 'Generic taming only',
  unknown: 'Unknown',
}

const COLLECTION_SECTION_LABELS: Record<string, string> = {
  catalog_1: DEFAULT_STAT_SECTION_HEADING,
  catalog_2: DEFAULT_STAT_SECTION_HEADING,
}

/** Detect internal snake_case or catalog collection tokens shown as UI labels. */
export const RAW_INTERNAL_CODE_IN_UI =
  /\b(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|catalog_\d+)\b/i

export function looksLikeInternalCode(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (/^catalog_\d+$/i.test(trimmed)) return true
  return /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/i.test(trimmed)
}

export function isMountOrPetStatSection(section: { lineTokens: Array<string | number> }): boolean {
  const tokens = section.lineTokens.map((token) => String(token).trim())
  return tokens.includes('Health') && tokens.includes('Stamina')
}

export function effectCategoryLabel(category: string): string {
  const key = category.trim().toLowerCase()
  return EFFECT_CATEGORY_LABELS[key] ?? displayUserFacingLabel(category)
}

export function acquisitionStatusLabel(status: string): string {
  const key = status.trim().toLowerCase()
  return ACQUISITION_STATUS_LABELS[key] ?? displayUserFacingLabel(status)
}

export function storeSellerLabel(seller: string): string {
  const text = seller.trim()
  if (!text) return text
  if (/^store_/i.test(text)) {
    return titleCase(text.replace(/^store_/i, '').replaceAll('_', ' '))
  }
  return text
}

export function displayUserFacingLabel(raw: string): string {
  const text = raw.trim()
  if (!text) return text
  if (/^store_/i.test(text)) return storeSellerLabel(text)
  const lower = text.toLowerCase()
  if (EFFECT_CATEGORY_LABELS[lower]) return EFFECT_CATEGORY_LABELS[lower]!
  if (ACQUISITION_STATUS_LABELS[lower]) return ACQUISITION_STATUS_LABELS[lower]!
  if (COLLECTION_SECTION_LABELS[lower]) return COLLECTION_SECTION_LABELS[lower]!
  if (!looksLikeInternalCode(text)) return text
  return titleCase(text.replaceAll('_', ' '))
}

export function collectionSectionLabel(collection: string): string {
  const key = collection.trim().toLowerCase()
  return COLLECTION_SECTION_LABELS[key] ?? displayUserFacingLabel(collection)
}

export function resolvedSectionTitle(section: RestoredSection): string {
  const stored = section.title.trim()
  const collection = section.collection.trim()
  if (!stored || stored === collection) {
    if (isMountOrPetStatSection(section)) return DEFAULT_STAT_SECTION_HEADING
    if (collection) return collectionSectionLabel(collection)
    return DEFAULT_STAT_SECTION_HEADING
  }
  if (stored === collection || /^catalog_\d+$/i.test(stored)) {
    return collectionSectionLabel(stored)
  }
  if (/^Dispatch Operations\b/i.test(stored)) return 'Dispatch Operations'
  return displayUserFacingLabel(stored)
}

export function formatEffectLine(name: string, category: string | null | undefined): string {
  const trimmedCategory = category?.trim()
  if (!trimmedCategory) return name
  const categoryLabel = effectCategoryLabel(trimmedCategory)
  const suffix = `(${categoryLabel})`
  if (name.trim().endsWith(suffix)) return name
  if (new RegExp(`\\(${categoryLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`, 'i').test(name)) {
    return name
  }
  return `${name} (${categoryLabel})`
}

/** True when text is safe to show in UI (no raw internal codes). */
export function textHasNoRawInternalCode(text: string): boolean {
  if (!text.trim()) return true
  return !RAW_INTERNAL_CODE_IN_UI.test(text)
}