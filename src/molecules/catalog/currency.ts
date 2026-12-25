import {
  COPPER_CURRENCY_ICON,
  COPPER_PER_SILVER,
  SILVER_CURRENCY_ICON,
} from '../../atoms/currencyUnits.ts'

export { COPPER_CURRENCY_ICON, COPPER_PER_SILVER, SILVER_CURRENCY_ICON }

export type StatedCurrency = 'copper' | 'silver'

export interface PriceDisplay {
  coin: StatedCurrency
  amountText: string
}

import { stripThousandsCommasFromPriceAmount } from './priceAmountFormat.ts'

function formatPriceAmount(amount: number): string {
  let text: string
  if (Number.isInteger(amount)) text = String(amount)
  else {
    const fixed = amount.toFixed(4)
    text = fixed.replace(/\.?0+$/, '') || '0'
  }
  return stripThousandsCommasFromPriceAmount(text)
}

/** Michael's rule: copper coin only when |copper| ≤ 1; otherwise silver at 100:1. No commas in UI. */
export function priceDisplayFromCopper(copper: number): PriceDisplay {
  const coin: StatedCurrency = Math.abs(copper) > 1 ? 'silver' : 'copper'
  const amount = coin === 'silver' ? copper / COPPER_PER_SILVER : copper
  return { coin, amountText: formatPriceAmount(amount) }
}

/** @deprecated Use priceDisplayFromCopper; kept for tests migrating off legacy helpers. */
export function displayedCurrency(copper: number): PriceDisplay & { unit: StatedCurrency; amount: number; text: string } {
  const display = priceDisplayFromCopper(copper)
  const amount = display.coin === 'silver' ? copper / COPPER_PER_SILVER : copper
  return {
    ...display,
    unit: display.coin,
    amount,
    text: `${display.amountText} ${display.coin}`,
  }
}

export function currencyIconPath(unit: StatedCurrency): string {
  return unit === 'copper' ? COPPER_CURRENCY_ICON : SILVER_CURRENCY_ICON
}

export function formatUnstatedPrice(text: string | null | undefined): string {
  if (text == null || text.trim() === '') return 'Unknown'
  return `${text} (currency not stated)`
}

export function toCopper(value: number, currency: StatedCurrency): number {
  if (!Number.isFinite(value)) return 0
  if (currency === 'silver') return Math.round(value * COPPER_PER_SILVER)
  return Math.round(value)
}

/** Test helper: includes unit word for assertions only; UI uses Price + priceDisplayFromCopper. */
export function formatDisplayedCurrency(copper: number): string {
  const display = priceDisplayFromCopper(copper)
  return `${display.amountText} ${display.coin}`
}

/** Visually hidden suffix for screen readers and Read Aloud (includes leading space). */
export function currencySrOnlyUnit(unit: StatedCurrency): string {
  return unit === 'silver' ? ' silver' : ' copper'
}

/** Raw stored copper integer for tooltips and copper-only amounts (no thousands commas). */
export function formatRawCopperAmount(copper: number): string {
  return stripThousandsCommasFromPriceAmount(String(Math.round(copper)))
}

/** @deprecated Silver-denominated input; converts to copper then displays. */
export function formatSilverPrice(silverAmount: number): string {
  return formatDisplayedCurrency(toCopper(silverAmount, 'silver'))
}