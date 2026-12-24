import { isBarePrice } from './craftingCost.ts'
import { displayedCurrency } from './currency.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { recoverableSellLabelJustified, vendorCopperForShop } from './recoverableTokenScale.ts'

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
    if (/^\d+$/.test(tokenText)) {
      prices.push({
        label: 'Buyback price',
        priceText: tokenText,
        currency: 'silver',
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