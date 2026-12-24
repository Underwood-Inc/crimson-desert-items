import type { ItemRecord } from './itemRecord.ts'

export type TooltipPresentation = 'catalog' | 'material' | 'currency'

export type CurrencyTooltipUnit = 'copper' | 'silver'

export interface TooltipDetail {
  presentation: TooltipPresentation
  item: ItemRecord | null
  currencyUnit?: CurrencyTooltipUnit
}

const MATERIAL_PREFIX = 'mat:'
const CURRENCY_PREFIX = 'cur:'

export const COPPER_CURRENCY_ITEM_ID = 'copper'

export function materialTooltipId(itemId: string): string {
  return `${MATERIAL_PREFIX}${itemId}`
}

export function currencyTooltipId(unit: CurrencyTooltipUnit): string {
  return `${CURRENCY_PREFIX}${unit}`
}

export function parseTooltipTargetId(id: string): {
  itemId: string
  presentation: TooltipPresentation
  currencyUnit?: CurrencyTooltipUnit
} {
  if (id.startsWith(MATERIAL_PREFIX)) {
    return { itemId: id.slice(MATERIAL_PREFIX.length), presentation: 'material' }
  }
  if (id.startsWith(CURRENCY_PREFIX)) {
    const unit = id.slice(CURRENCY_PREFIX.length) as CurrencyTooltipUnit
    return {
      itemId: unit === 'copper' ? COPPER_CURRENCY_ITEM_ID : '',
      presentation: 'currency',
      currencyUnit: unit,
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