import type { RestoredSection } from '../../atoms/restoredTypes.ts'

const MERGE_TITLES = new Set([
  'Sold By',
  'Vendors',
  'Dropped By',
  'Quest Rewards',
  'Dispatch',
  'Locations',
  'Lying in the World',
  'From Objects in the World',
])

const CRAFTING_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])

function mergeKey(title: string): string | null {
  const trimmed = title.trim()
  if (CRAFTING_TITLES.has(trimmed)) return 'Crafting Recipes'
  if (MERGE_TITLES.has(trimmed)) return trimmed
  return null
}

export function mergeItemSections(sections: RestoredSection[]): RestoredSection[] {
  const merged: RestoredSection[] = []
  const indexByTitle = new Map<string, number>()
  for (const section of sections) {
    const title = section.title.trim()
    const key = mergeKey(title)
    if (key == null) {
      merged.push(section)
      continue
    }
    const existingIndex = indexByTitle.get(key)
    if (existingIndex == null) {
      indexByTitle.set(key, merged.length)
      merged.push({
        ...section,
        title: key,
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