/** THGL listing badge chips mistaken as subcategory during scrape/import. */
export const SCRAPED_SUBCATEGORY_BADGES = ['NEW', 'HOT', 'UPDATED', 'ALL']

export function isScrapedSubcategoryBadge(value) {
  if (value == null) return false
  const trimmed = String(value).trim()
  return trimmed !== '' && SCRAPED_SUBCATEGORY_BADGES.includes(trimmed)
}

export function isAlchemyConsumableName(name) {
  const trimmed = String(name).trim()
  return trimmed.startsWith('Alchemy Formula:') || /elixir$/i.test(trimmed)
}

/** @returns {string | null} */
export function normalizeBadgeSubcategory(raw, category, itemName) {
  if (!isScrapedSubcategoryBadge(raw)) return raw
  if (category === 'consumables' && isAlchemyConsumableName(itemName)) {
    return 'Alchemy'
  }
  return null
}