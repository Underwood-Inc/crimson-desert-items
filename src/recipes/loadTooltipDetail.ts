import {
  COPPER_CURRENCY_ITEM_ID,
  parseTooltipTargetId,
  type TooltipDetail,
} from '../atoms/tooltipTarget.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export function loadTooltipDetail(catalog: ItemCatalog, id: string): TooltipDetail | null {
  const target = parseTooltipTargetId(id)
  if (target.presentation === 'currency' && target.currencyUnit) {
    const itemId = target.currencyUnit === 'copper' ? COPPER_CURRENCY_ITEM_ID : ''
    const item = itemId ? catalog.getItemDetail(itemId) : null
    return {
      presentation: 'currency',
      currencyUnit: target.currencyUnit,
      item,
      priceCopper: target.priceCopper,
    }
  }
  const item = catalog.getItemDetail(target.itemId)
  if (!item) return null
  if (target.presentation === 'material') {
    return { presentation: 'material', item }
  }
  return { presentation: 'catalog', item }
}