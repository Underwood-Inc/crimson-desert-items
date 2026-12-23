import { isBarePrice } from './craftingCost.ts'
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
  const sellLabel = recoverableSellLabelJustified(
    sellToken,
    context.knownSellCopper,
    vendorCopper,
    context.silverPriceBase,
  )

  prices.push({
    label: sellLabel ? 'Sell price' : 'Recoverable price',
    priceText: sellToken,
    currency: 'silver',
  })

  if (vendorCopper != null) {
    const silver = vendorCopper / 100
    if (Number.isInteger(silver)) {
      prices.push({
        label: 'Vendor purchase price',
        priceText: String(silver),
        currency: 'silver',
      })
    } else {
      prices.push({
        label: 'Vendor purchase price',
        priceText: String(vendorCopper),
        currency: 'copper',
      })
    }
  } else if (
    context.silverPriceBase != null &&
    vendorCopper == null &&
    recoverableTokenCopper(sellToken) === context.silverPriceBase
  ) {
    prices.push({
      label: 'Vendor purchase price',
      priceText: String(context.silverPriceBase),
      currency: 'silver',
    })
  }

  return prices
}