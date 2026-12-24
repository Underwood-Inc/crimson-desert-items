import { isBarePrice } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'

/** Recoverable numeric tokens use the same display scale as decimal tokens (15.1 → 1,510 copper). */
export function recoverableTokenCopper(token: string): number | null {
  if (!isBarePrice(token)) return null
  const value = Number(token)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 100)
}

export function vendorCopperForShop(
  shop: string,
  vendorQuotes: ScrapedPriceQuote[],
): number | null {
  const shopKey = shop.trim().toLowerCase()
  const vendor = vendorQuotes.find((quote) => {
    if (quote.kind !== 'vendor') return false
    const label = quote.label.trim().toLowerCase()
    return label === shopKey || label.includes(shopKey) || shopKey.includes(label)
  })
  if (!vendor) return null
  return toCopper(vendor.value, vendor.currency)
}

/** True only when a stored or scraped sell quote matches the recoverable token. */
export function recoverableSellLabelJustified(token: string, knownSellCopper: number | null): boolean {
  const tokenCopper = recoverableTokenCopper(token)
  if (tokenCopper == null || knownSellCopper == null) return false
  return tokenCopper === knownSellCopper
}