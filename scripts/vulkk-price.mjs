/**
 * VULKK shop/item price text → copper.
 * - Integer with no decimal point (e.g. "18", "45") → copper.
 * - Decimal (e.g. "780.00", "8.54") → silver and copper parts: whole*100 + fraction (two digits).
 */
export function vulkkPriceTextToCopper(priceText) {
  const s = String(priceText ?? '')
    .replace(/,/g, '')
    .trim()
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  if (!s.includes('.')) return Math.round(Number(s))
  const [whole, fracRaw = ''] = s.split('.')
  const frac = fracRaw.padEnd(2, '0').slice(0, 2)
  const w = Number(whole)
  const f = Number(frac)
  if (!Number.isFinite(w) || !Number.isFinite(f)) return null
  return w * 100 + f
}

export function gamingToolsSlugToVulkkItemPath(slug) {
  return String(slug ?? '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')
}

export const VULKK_ITEM_BASE = 'https://vulkk.com/database/crimson-desert/items/'
export const VULKK_STORE_BASE = 'https://vulkk.com/database/crimson-desert/stores/'