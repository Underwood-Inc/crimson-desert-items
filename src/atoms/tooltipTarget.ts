import type { ItemRecord } from './itemRecord.ts'

export type TooltipPresentation = 'catalog' | 'material' | 'currency'

export type CurrencyTooltipUnit = 'copper' | 'silver'

export interface TooltipDetail {
  presentation: TooltipPresentation
  item: ItemRecord | null
  currencyUnit?: CurrencyTooltipUnit
  /** Integer copper behind a silver coin trigger (silver tooltips only). */
  priceCopper?: number
}

const MATERIAL_PREFIX = 'mat:'
const CURRENCY_PREFIX = 'cur:'

export const COPPER_CURRENCY_ITEM_ID = 'copper'

export function materialTooltipId(itemId: string): string {
  return `${MATERIAL_PREFIX}${itemId}`
}

export function currencyTooltipId(unit: CurrencyTooltipUnit, priceCopper?: number | null): string {
  if (unit === 'silver' && priceCopper != null && Number.isFinite(priceCopper)) {
    return `${CURRENCY_PREFIX}silver:${Math.round(priceCopper)}`
  }
  return `${CURRENCY_PREFIX}${unit}`
}

function parseCurrencyTooltipBody(body: string): {
  currencyUnit: CurrencyTooltipUnit
  priceCopper?: number
} | null {
  const match = body.match(/^(copper|silver)(?::(-?\d+))?$/)
  if (!match) return null
  const currencyUnit = match[1] as CurrencyTooltipUnit
  const priceCopper = match[2] != null ? Number(match[2]) : undefined
  return { currencyUnit, priceCopper }
}

export function parseTooltipTargetId(id: string): {
  itemId: string
  presentation: TooltipPresentation
  currencyUnit?: CurrencyTooltipUnit
  priceCopper?: number
} {
  if (id.startsWith(MATERIAL_PREFIX)) {
    return { itemId: id.slice(MATERIAL_PREFIX.length), presentation: 'material' }
  }
  if (id.startsWith(CURRENCY_PREFIX)) {
    const parsed = parseCurrencyTooltipBody(id.slice(CURRENCY_PREFIX.length))
    const unit = parsed?.currencyUnit ?? (id.slice(CURRENCY_PREFIX.length) as CurrencyTooltipUnit)
    return {
      itemId: unit === 'copper' ? COPPER_CURRENCY_ITEM_ID : '',
      presentation: 'currency',
      currencyUnit: unit,
      priceCopper: parsed?.priceCopper,
    }
  }
  return { itemId: id, presentation: 'catalog' }
}

export function isMaterialTooltipId(id: string): boolean {
  return id.startsWith(MATERIAL_PREFIX)
}

export function isCurrencyTooltipId(id: string): boolean {
  return id.startsWith(CURRENCY_PREFIX)
}

export function isNestedRichTooltipId(id: string): boolean {
  return isMaterialTooltipId(id) || isCurrencyTooltipId(id)
}