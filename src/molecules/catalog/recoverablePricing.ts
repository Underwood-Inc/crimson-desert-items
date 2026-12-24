import { isBarePrice } from './craftingCost.ts'
import { displayedCurrency } from './currency.ts'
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
  priceText: string
  currency?: 'copper' | 'silver'
}

export function labeledRecoverablePrices(
  shop: string,
  sellToken: string,
  context: RecoverableItemContext,
): LabeledRecoverablePrice[] {
  const prices: LabeledRecoverablePrice[] = []
  if (!isBarePrice(sellToken)) return prices

  const vendorCopper = vendorCopperForShop(shop, context.vendorQuotes)
  const sellLabel = recoverableSellLabelJustified(sellToken, context.knownSellCopper)

  if (vendorCopper != null) {
    const tokenText = sellToken.trim()
    const tokenCopper = /^\d+$/.test(tokenText) ? recoverableTokenCopper(tokenText) : null
    const equipmentBuyback =
      /equipment shop/i.test(shop) &&
      vendorCopper > Math.max((context.knownSellCopper ?? 0) * 5, 500)
    if (equipmentBuyback && !/^\d+$/.test(tokenText)) {
      const buybackDisplay = displayedCurrency(vendorCopper)
      prices.push({
        label: 'Buyback price',
        priceText: buybackDisplay.amountText,
        currency: buybackDisplay.unit,
      })
    } else if (tokenCopper != null) {
      const buybackDisplay = displayedCurrency(tokenCopper)
      prices.push({
        label: 'Buyback price',
        priceText: buybackDisplay.amountText,
        currency: buybackDisplay.unit,
      })
    } else {
      const buybackDisplay = displayedCurrency(vendorCopper)
      prices.push({
        label: 'Buyback price',
        priceText: buybackDisplay.amountText,
        currency: buybackDisplay.unit,
      })
    }
  } else if (!sellLabel && context.knownSellCopper != null) {
    const buybackDisplay = displayedCurrency(context.knownSellCopper)
    prices.push({
      label: 'Buyback price',
      priceText: buybackDisplay.amountText,
      currency: buybackDisplay.unit,
    })
  } else if (!sellLabel) {
    prices.push({
      label: 'Buyback price',
      priceText: sellToken,
      currency: 'silver',
    })
  }

  return prices
}