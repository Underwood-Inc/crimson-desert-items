import type { RestoredSection } from '../../atoms/restoredTypes.ts'

const MERGE_TITLES = new Set([
  'Sold By',
  'Vendors',
  'Dropped By',
  'Quest Rewards',
  'Locations',
  'Lying in the World',
  'From Objects in the World',
])

export function mergeItemSections(sections: RestoredSection[]): RestoredSection[] {
  const merged: RestoredSection[] = []
  const indexByTitle = new Map<string, number>()
  for (const section of sections) {
    const title = section.title.trim()
    if (!MERGE_TITLES.has(title)) {
      merged.push(section)
      continue
    }
    const existingIndex = indexByTitle.get(title)
    if (existingIndex == null) {
      indexByTitle.set(title, merged.length)
      merged.push({
        ...section,
        lineTokens: [...section.lineTokens],
        lines: [...section.lines],
      })
      continue
    }
    const existing = merged[existingIndex]!
    existing.lineTokens = [...existing.lineTokens, ...section.lineTokens]
    existing.lines = [...existing.lines, ...section.lines]
  }
  return merged
}