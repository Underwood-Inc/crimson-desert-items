import { isBarePrice } from './craftingCost.ts'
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

  if (sellLabel) {
    prices.push({
      label: 'Sell price',
      priceText: sellToken,
      currency: 'silver',
    })
  }

  if (vendorCopper != null) {
    const tokenText = sellToken.trim()
    if (/^\d+$/.test(tokenText)) {
      prices.push({
        label: 'Buyback price',
        priceText: tokenText,
        currency: 'silver',
      })
    } else {
      const silver = vendorCopper / 100
      if (Number.isInteger(silver)) {
        prices.push({
          label: 'Buyback price',
          priceText: String(silver),
          currency: 'silver',
        })
      } else {
        prices.push({
          label: 'Buyback price',
          priceText: String(vendorCopper),
          currency: 'copper',
        })
      }
    }
  } else if (!sellLabel) {
    prices.push({
      label: 'Buyback price',
      priceText: sellToken,
      currency: 'silver',
    })
  }

  return prices
}