/** UI badge strings scraped from th.gl listing chips — not real taxonomy. */
export const SCRAPED_SUBCATEGORY_BADGES = new Set([
  'NEW',
  'HOT',
  'UPDATED',
  'ALL',
])

export function isScrapedSubcategoryBadge(value: string | null | undefined): boolean {
  if (value == null) return false
  const trimmed = value.trim()
  return trimmed !== '' && SCRAPED_SUBCATEGORY_BADGES.has(trimmed)
}

/** Canonical slot-group key used in drill paths and group cards (`''` = No slot). */
export function normalizeTaxonomySubcategory(raw: string | null | undefined): string {
  if (raw == null || raw.trim() === '') return ''
  if (isScrapedSubcategoryBadge(raw)) return ''
  return raw
}

/** Resolved subcategory stored on items after normalization (null = unslotted). */
export function normalizeStoredSubcategory(
  raw: string | null | undefined,
  category: string,
  itemName: string,
): string | null {
  if (raw == null || raw.trim() === '') return null
  if (isScrapedSubcategoryBadge(raw)) {
    if (category === 'consumables' && isAlchemyConsumable(itemName)) {
      return 'Alchemy'
    }
    return null
  }
  return raw
}

function isAlchemyConsumable(name: string): boolean {
  const trimmed = name.trim()
  return (
    trimmed.startsWith('Alchemy Formula:') ||
    /elixir$/i.test(trimmed) ||
    trimmed.includes('Potion') ||
    (trimmed.includes('Alchemy') && categoryIsConsumableAlchemyHint(trimmed))
  )
}

function categoryIsConsumableAlchemyHint(name: string): boolean {
  return /formula/i.test(name)
}