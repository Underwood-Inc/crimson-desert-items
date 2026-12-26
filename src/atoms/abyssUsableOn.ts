/** Canonical Abyss Gear socket equipment types (verified sources). */
export const ABYSS_USABLE_ON_TYPES = [
  'Armor',
  'Footwear',
  'Gloves',
  'One-Handed Weapons',
  'Ranged Weapons',
  'Shields',
  'Two-Handed Weapons',
  'Weapons',
] as const

export type AbyssUsableOnType = (typeof ABYSS_USABLE_ON_TYPES)[number]

const ORDER = new Map<string, number>(
  ABYSS_USABLE_ON_TYPES.map((label, index) => [label, index]),
)

export function sortAbyssUsableOn(values: readonly string[]): string[] {
  return [...values].sort((left, right) => {
    const a = ORDER.get(left) ?? 999
    const b = ORDER.get(right) ?? 999
    if (a !== b) return a - b
    return left.localeCompare(right)
  })
}