import { bareStoredPriceToCopper, isBarePrice } from './craftingCost.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

export interface RecoverableItemContext {
  silverPriceBase: number | null
  vendorQuotes: ScrapedPriceQuote[]
  /** Known sell value in copper from scraped sell rows or stored sell price. */
  knownSellCopper: number | null
}

export interface LabeledRecoverablePrice {
  label: string
  priceText: string
  currency?: 'copper' | 'silver'
}

function recoverableTokenMatchesSell(token: string, knownSellCopper: number | null): boolean {
  if (knownSellCopper == null) return false
  const asCopper = bareStoredPriceToCopper(token)
  return asCopper != null && asCopper === knownSellCopper
}

/** Recoverable numeric tokens are only sell prices when they match the catalog sell value. */
export function labeledRecoverablePrices(
  shop: string,
  sellToken: string,
  context: RecoverableItemContext,
): LabeledRecoverablePrice[] {
  const prices: LabeledRecoverablePrice[] = []
  if (!isBarePrice(sellToken)) return prices

  if (recoverableTokenMatchesSell(sellToken, context.knownSellCopper)) {
    prices.push({ label: 'Sell price', priceText: sellToken })
  } else {
    prices.push({ label: 'Recoverable price', priceText: sellToken })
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
        label: 'Vendor purchase price',
        priceText: String(vendor.value),
        currency: 'silver' as const,
      })
    } else {
      const silver = vendor.value / 100
      if (Number.isInteger(silver)) {
        prices.push({ label: 'Vendor purchase price', priceText: String(silver), currency: 'silver' as const })
      } else {
        prices.push({ label: 'Vendor purchase price', priceText: String(vendor.value), currency: 'copper' as const })
      }
    }
  } else if (
    context.silverPriceBase != null &&
    recoverableTokenMatchesSell(sellToken, context.knownSellCopper)
  ) {
    prices.push({
      label: 'Vendor purchase price',
      priceText: String(context.silverPriceBase),
      currency: 'silver',
    })
  }

  return prices
}