import { CATALOG_COPY } from './catalogCopy.ts'

/** Desktop embedded details page: two columns from this width up. */
export const EMBEDDED_DETAIL_DESKTOP_MIN_PX = 960

export const EMBEDDED_DETAIL_MAX_WIDTH_TWO_COL_PX = 1180
export const EMBEDDED_DETAIL_MAX_WIDTH_SINGLE_COL_PX = 820

const CRAFTING_SECTION_TITLES = new Set([
  'crafting recipes',
  'crafting recipe',
  'crafting',
  'used in',
  CATALOG_COPY.refinement.trim().toLowerCase(),
  CATALOG_COPY.refinementAlternatives.trim().toLowerCase(),
  CATALOG_COPY.craftingAlternatives.trim().toLowerCase(),
])

export function isProgressionCraftingDetailTitle(title: string): boolean {
  return CRAFTING_SECTION_TITLES.has(title.trim().toLowerCase())
}

export function partitionEmbeddedDetailSections<T extends { title: string }>(
  sections: readonly T[],
): { left: T[]; right: T[]; twoColumn: boolean } {
  const left: T[] = []
  const right: T[] = []
  for (const section of sections) {
    if (isProgressionCraftingDetailTitle(section.title)) {
      right.push(section)
    } else {
      left.push(section)
    }
  }
  if (right.length === 0) {
    return { left: [...sections], right: [], twoColumn: false }
  }
  return { left, right, twoColumn: true }
}