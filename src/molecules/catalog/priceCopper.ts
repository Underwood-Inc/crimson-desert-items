import { COPPER_PER_SILVER } from '../../atoms/currencyUnits.ts'

function isBarePrice(text: string): boolean {
  return /^[\d,]+(?:\.\d+)?$/.test(text.trim())
}

/**
 * scraped_prices.amount: copper integer. Evidence: 4,640 rows with currency='copper';
 * crossroads-necklace vendor amount 320000 matches items.buy_price '3,200.00' silver.
 */
export function scrapedRowToCopper(amount: number, currency: string | null): number {
  const n = Number(amount)
  if (!Number.isFinite(n)) return 0
  if (currency === 'silver') return Math.round(n * COPPER_PER_SILVER)
  return Math.round(n)
}

/**
 * items.buy_price / items.sell_price: silver as text (commas, decimals).
 * Evidence: crossroads-necklace buy_price 3,200.00 → 320,000 copper scraped vendor.
 */
export function catalogSilverTextToCopper(text: string | number | null | undefined): number | null {
  if (text == null) return null
  if (typeof text === 'number' && Number.isFinite(text)) return Math.round(text)
  const trimmed = String(text).trim().replace(/,/g, '')
  if (!trimmed) return null
  const silver = Number(trimmed)
  if (!Number.isFinite(silver)) return null
  return Math.round(silver * COPPER_PER_SILVER)
}

/**
 * item_metrics base_value for metric_key=price: copper (not silver).
 * Evidence: ancient-shield base_value 1510 matches sell 15.1 silver and scraped sell 1510 copper.
 */
export function metricPriceBaseToCopper(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null
  return Math.round(value)
}

/**
 * refinement_levels.price: copper. Evidence: ancient-shield level 0 price 1510 matches metric base.
 */
export function refinementLevelPriceToCopper(value: number | null | undefined): number | null {
  return metricPriceBaseToCopper(value)
}

/**
 * Sold By / Recoverable bare section tokens (catalog_2): decimal token is silver;
 * bare integer is copper unless knownSellCopper matches the silver-scaled reading.
 */
export function soldBySectionTokenToCopper(
  text: string | null | undefined,
  knownSellCopper: number | null,
): number | null {
  if (text == null) return null
  const trimmed = text.trim()
  if (!isBarePrice(trimmed)) return null
  const normalized = trimmed.replace(/,/g, '')
  const value = Number(normalized)
  if (!Number.isFinite(value)) return null
  if (normalized.includes('.')) return Math.round(value * COPPER_PER_SILVER)
  const asCopper = Math.round(value)
  const asSilverCopper = Math.round(value * COPPER_PER_SILVER)
  if (knownSellCopper != null) {
    if (asSilverCopper === knownSellCopper) return asSilverCopper
    if (asCopper === knownSellCopper) return asCopper
  }
  return asCopper
}

export function recoverableSectionTokenToCopper(
  token: string,
  knownSellCopper: number | null,
): number | null {
  return soldBySectionTokenToCopper(token, knownSellCopper)
}