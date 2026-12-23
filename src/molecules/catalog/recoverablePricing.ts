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

  prices.push({
    label: sellLabel ? 'Sell price' : 'Recoverable buyback price',
    priceText: sellToken,
    currency: 'silver',
  })

  if (vendorCopper != null) {
    const silver = vendorCopper / 100
    const buybackLabel = sellLabel
      ? 'Buy from vendor'
      : 'Recoverable buyback from vendor'
    if (Number.isInteger(silver)) {
      prices.push({
        label: buybackLabel,
        priceText: String(silver),
        currency: 'silver',
      })
    } else {
      prices.push({
        label: buybackLabel,
        priceText: String(vendorCopper),
        currency: 'copper',
      })
    }
  }

  return prices
}