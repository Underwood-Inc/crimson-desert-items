import { bareStoredPriceToCopper, bareVendorPriceProps, isBarePrice } from './craftingCost.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

export interface RecoverableItemContext {
  silverPriceBase: number | null
  vendorQuotes: ScrapedPriceQuote[]
}

export interface LabeledRecoverablePrice {
  label: string
  priceText: string
}

/** Recoverable numeric tokens are sell-value displays, not shop repurchase prices. */
export function labeledRecoverablePrices(
  shop: string,
  sellToken: string,
  context: RecoverableItemContext,
): LabeledRecoverablePrice[] {
  const prices: LabeledRecoverablePrice[] = []
  if (!isBarePrice(sellToken)) return prices

  const props = bareVendorPriceProps(sellToken)
  if (props?.silver != null) {
    prices.push({ label: 'Sell price (silver)', priceText: sellToken })
  } else if (props?.copper != null) {
    prices.push({ label: 'Sell price (silver)', priceText: sellToken })
  }

  const shopKey = shop.trim().toLowerCase()
  const vendor = context.vendorQuotes.find((quote) => {
    if (quote.kind !== 'vendor') return false
    const label = quote.label.trim().toLowerCase()
    return label === shopKey || label.includes(shopKey) || shopKey.includes(label)
  })

  if (vendor) {
    if (vendor.currency === 'silver') {
      prices.push({
        label: 'Vendor purchase price (silver)',
        priceText: String(vendor.value),
      })
    } else {
      const silver = vendor.value / 100
      if (Number.isInteger(silver)) {
        prices.push({ label: 'Vendor purchase price (silver)', priceText: String(silver) })
      } else {
        prices.push({ label: 'Vendor purchase price (copper)', priceText: String(vendor.value) })
      }
    }
  } else if (context.silverPriceBase != null) {
    const sellCopper = bareStoredPriceToCopper(sellToken)
    if (sellCopper == null || context.silverPriceBase * 100 !== sellCopper) {
      prices.push({
        label: 'Vendor purchase price (silver)',
        priceText: String(context.silverPriceBase),
      })
    }
  }

  return prices
}