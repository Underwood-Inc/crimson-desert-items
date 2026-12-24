import { bareStoredPriceToCopper, isBarePrice } from './craftingCost.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import {
  recoverableSellLabelJustified,
  recoverableTokenCopper,
  vendorCopperForShop,
} from './recoverableTokenScale.ts'

export interface RecoverableItemContext {
  silverPriceBase: number | null
  vendorQuotes: ScrapedPriceQuote[]
  knownSellCopper: number | null
}

export interface LabeledRecoverablePrice {
  label: string
  copper: number
}

function storedTokenCopper(token: string | number): number | null {
  return bareStoredPriceToCopper(token)
}

export function labeledRecoverablePrices(
  shop: string,
  sellToken: string | number,
  context: RecoverableItemContext,
): LabeledRecoverablePrice[] {
  const prices: LabeledRecoverablePrice[] = []
  const tokenText = typeof sellToken === 'number' ? String(sellToken) : sellToken.trim()
  if (typeof sellToken !== 'number' && !isBarePrice(tokenText)) return prices

  const vendorCopper = vendorCopperForShop(shop, context.vendorQuotes)
  const sellLabel = recoverableSellLabelJustified(tokenText, context.knownSellCopper)

  if (vendorCopper != null) {
    const tokenCopper = /^\d+$/.test(tokenText) ? recoverableTokenCopper(tokenText) : storedTokenCopper(sellToken)
    const equipmentBuyback =
      /equipment shop/i.test(shop) &&
      vendorCopper > Math.max((context.knownSellCopper ?? 0) * 5, 500)
    if (equipmentBuyback && !/^\d+$/.test(tokenText)) {
      prices.push({ label: 'Buyback price', copper: vendorCopper })
    } else if (tokenCopper != null) {
      prices.push({ label: 'Buyback price', copper: tokenCopper })
    } else {
      prices.push({ label: 'Buyback price', copper: vendorCopper })
    }
  } else if (!sellLabel && context.knownSellCopper != null) {
    prices.push({ label: 'Buyback price', copper: context.knownSellCopper })
  } else if (!sellLabel) {
    const parsed = storedTokenCopper(sellToken)
    if (parsed != null) prices.push({ label: 'Buyback price', copper: parsed })
  }

  return prices
}