import type { RestoredSection } from '../../atoms/restoredTypes.ts'

const MERGE_TITLES = new Set([
  'Sold By',
  'Vendors',
  'Dropped By',
  'Quest Rewards',
  'Dispatch',
  'Dispatch Operations',
  'Locations',
  'Lying in the World',
  'From Objects in the World',
  'From Items in Your Bag',
  'Can Be Crafted Into',
])

const MERGE_KEEP_FIRST_ONLY = new Set(['Stats', 'Socket Stats', 'Refinement', 'Location'])

const CRAFTING_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])

function mergeKey(title: string): string | null {
  const trimmed = title.trim()
  if (CRAFTING_TITLES.has(trimmed)) return 'Crafting Recipes'
  if (/^Sockets?(\s*\(\d+\))?$/i.test(trimmed) || trimmed === 'Sockets') return 'Socket Stats'
  if (/^NPC Trust\b/i.test(trimmed)) return trimmed.replace(/\s+\d+$/, '').trim()
  if (/^Dispatch Operations\b/i.test(trimmed)) return 'Dispatch Operations'
  if (trimmed === 'Dispatch') return 'Dispatch Operations'
  if (MERGE_TITLES.has(trimmed)) return trimmed
  if (MERGE_KEEP_FIRST_ONLY.has(trimmed)) return trimmed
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
    if (
      MERGE_KEEP_FIRST_ONLY.has(key) ||
      key === 'Stats' ||
      key === 'Socket Stats' ||
      key === 'Crafting Recipes' ||
      key.startsWith('NPC Trust')
    ) {
      continue
    }
    if (key === 'Dispatch Operations' || key === 'Dispatch') {
      const introPrefix = 'Camp dispatch operations that can reward this item.'
      let start = 0
      if (
        String(section.lineTokens[0] ?? '').trim().startsWith(introPrefix.slice(0, 24)) &&
        existing.lineTokens.some((token) => String(token).trim().startsWith(introPrefix.slice(0, 24)))
      ) {
        start = 1
      }
      for (let index = start; index < section.lineTokens.length; index += 1) {
        const token = section.lineTokens[index] ?? ''
        if (token) existing.lineTokens.push(token)
      }
      for (const line of section.lines) {
        if (!existing.lines.includes(line)) existing.lines.push(line)
      }
      continue
    }
    for (const token of section.lineTokens) {
      existing.lineTokens.push(token)
    }
    for (const line of section.lines) {
      if (!existing.lines.includes(line)) existing.lines.push(line)
    }
  }
  return merged
}