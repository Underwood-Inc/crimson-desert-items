import { CATALOG_COPY } from './catalogCopy.ts'
import { isNpcTrustSectionTitle } from './compactListPresentation.ts'

export interface DetailAccordionSectionModel {
  kind: 'table' | 'list' | 'text' | 'node'
  title: string
  entryCount?: number
  accordionBadge?: string | null
  items?: readonly unknown[]
  rows?: readonly unknown[]
}

const DEFAULT_EXPANDED = new Set(
  [
    CATALOG_COPY.description,
    CATALOG_COPY.sellPrice,
    CATALOG_COPY.metrics,
    CATALOG_COPY.refinement,
  ].map((title) => title.trim().toLowerCase()),
)

const DEFAULT_COLLAPSED = new Set(
  [
    CATALOG_COPY.acquisition,
    CATALOG_COPY.mapPoints,
    CATALOG_COPY.refinementAlternatives,
    CATALOG_COPY.craftingAlternatives,
    CATALOG_COPY.abyssGear,
    CATALOG_COPY.preSlotted,
    'Locations',
    'Location',
    'Crafting Recipes',
    'Crafting Recipe',
    'Crafting',
    'Used In',
    'Sold By',
    'Dropped By',
    'Recoverable Items',
    'Quest Rewards',
    'Vendors',
    'Lying in the World',
    'From Objects in the World',
    'How to Obtain',
    'NPC Trust Reward',
    'Dispatch Operations',
    'Dispatch',
    'Can Be Crafted Into',
    'From Items in Your Bag',
    'From Objects in the World',
  ].map((title) => title.trim().toLowerCase()),
)

export function embeddedDetailSectionDefaultExpanded(title: string): boolean {
  const key = title.trim().toLowerCase()
  if (DEFAULT_EXPANDED.has(key)) return true
  if (DEFAULT_COLLAPSED.has(key)) return false
  return true
}

export function detailSectionEntryCount(section: DetailAccordionSectionModel): number | null {
  if (section.entryCount != null && section.entryCount > 0) return section.entryCount
  if (section.kind === 'list' && section.items) {
    return section.items.length > 0 ? section.items.length : null
  }
  if (section.kind === 'table' && section.rows) {
    return section.rows.length > 0 ? section.rows.length : null
  }
  return null
}

export function detailSectionBadgeLabel(title: string, count: number): string | null {
  if (count <= 0) return null
  const lower = title.trim().toLowerCase()
  if (
    lower.includes('recipe') ||
    lower === 'crafting' ||
    lower === CATALOG_COPY.craftingAlternatives.trim().toLowerCase()
  ) {
    return `${count} recipe${count === 1 ? '' : 's'}`
  }
  if (lower === CATALOG_COPY.mapPoints.trim().toLowerCase()) {
    return `${count} point${count === 1 ? '' : 's'}`
  }
  if (isNpcTrustSectionTitle(title)) {
    return `${count} NPC${count === 1 ? '' : 's'}`
  }
  if (lower === 'dropped by') {
    return `${count} source${count === 1 ? '' : 's'}`
  }
  if (lower === 'dispatch operations' || lower === 'dispatch') {
    return `${count} operation${count === 1 ? '' : 's'}`
  }
  if (lower === 'can be crafted into') {
    return `${count} recipe${count === 1 ? '' : 's'}`
  }
  return String(count)
}

export function detailSectionBadgeForSection(section: DetailAccordionSectionModel): string | null {
  if (section.accordionBadge) return section.accordionBadge
  const count = detailSectionEntryCount(section)
  if (count == null) return null
  return detailSectionBadgeLabel(section.title, count)
}