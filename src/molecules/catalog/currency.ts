import {
  COPPER_CURRENCY_ICON,
  COPPER_PER_SILVER,
  SILVER_CURRENCY_ICON,
} from '../../atoms/currencyUnits.ts'

export { COPPER_CURRENCY_ICON, COPPER_PER_SILVER, SILVER_CURRENCY_ICON }

export type StatedCurrency = 'copper' | 'silver'

export interface DisplayedCurrency {
  unit: StatedCurrency
  amount: number
  amountText: string
  text: string
}

export function toCopper(amount: number, currency: StatedCurrency): number {
  return currency === 'silver' ? amount * COPPER_PER_SILVER : amount
}

export function silverFromCopper(copper: number): number {
  return copper / COPPER_PER_SILVER
}

function trimCurrencyNumber(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US')
  }
  return value.toLocaleString('en-US', {
    maximumFractionDigits: 4,
  })
}

export function displayedCurrency(copper: number): DisplayedCurrency {
  const unit: StatedCurrency = Math.abs(copper) >= COPPER_PER_SILVER ? 'silver' : 'copper'
  const amount = unit === 'silver' ? silverFromCopper(copper) : copper
  const amountText = trimCurrencyNumber(amount)
  return {
    unit,
    amount,
    amountText,
    text: `${amountText} ${unit}`,
  }
}

export function formatDisplayedCurrency(copper: number): string {
  return displayedCurrency(copper).text
}

export function formatSilverPrice(silver: number): string {
  return formatDisplayedCurrency(toCopper(silver, 'silver'))
}

export function currencyIconPath(unit: StatedCurrency): string {
  return unit === 'copper' ? COPPER_CURRENCY_ICON : SILVER_CURRENCY_ICON
}

export function formatUnstatedPrice(text: string | null | undefined): string {
  if (text == null || text.trim() === '') return 'Unknown'
  return `${text} (currency not stated)`
}
