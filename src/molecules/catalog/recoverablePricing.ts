import { bareStoredPriceToCopper, isBarePrice } from './storedPriceTokens.ts'
import { catalogSilverTextToCopper } from './priceCopper.ts'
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

function recoverableSellTokenCopper(
  sellToken: string | number,
  vendorCopper: number | null,
): number | null {
  if (typeof sellToken === 'number' && Number.isFinite(sellToken)) {
    const n = Math.round(sellToken)
    if (vendorCopper != null && n === vendorCopper) return n
    if (n >= 100) return n
    return recoverableTokenCopper(String(n))
  }
  const text = String(sellToken).trim()
  if (!isBarePrice(text)) return null
  if (text.includes('.')) return catalogSilverTextToCopper(text)
  if (vendorCopper != null) {
    const asSilver = recoverableTokenCopper(text)
    if (asSilver === vendorCopper) return asSilver
    const asCopper = Number(text)
    if (Number.isFinite(asCopper) && asCopper === vendorCopper) return asCopper
  }
  if (/^\d+$/.test(text)) {
    const intVal = Number(text)
    if (intVal >= 100) return intVal
    return recoverableTokenCopper(text)
  }
  return bareStoredPriceToCopper(text)
}

export function labeledRecoverablePrices(
  shop: string,
  sellToken: string | number,
  context: RecoverableItemContext,
): LabeledRecoverablePrice[] {
  const prices: LabeledRecoverablePrice[] = []
  const tokenText = typeof sellToken === 'number' ? String(sellToken) : sellToken.trim()
  // tokenText is always string below
  if (typeof sellToken !== 'number' && !isBarePrice(tokenText)) return prices

  const vendorCopper = vendorCopperForShop(shop, context.vendorQuotes)
  const sellLabel = recoverableSellLabelJustified(tokenText, context.knownSellCopper)

  if (vendorCopper != null) {
    const tokenCopper = recoverableSellTokenCopper(sellToken, vendorCopper)
    const equipmentBuyback =
      /equipment shop/i.test(shop) &&
      vendorCopper > Math.max((context.knownSellCopper ?? 0) * 5, 500)
    const preferVendorBuyback =
      equipmentBuyback &&
      (typeof sellToken !== 'number'
        ? tokenText.includes('.')
        : tokenCopper != null && vendorCopper >= Math.max(tokenCopper * 5, 500))
    if (preferVendorBuyback) {
      prices.push({ label: 'Buyback price', copper: vendorCopper })
    } else if (tokenCopper != null) {
      prices.push({ label: 'Buyback price', copper: tokenCopper })
    } else {
      prices.push({ label: 'Buyback price', copper: vendorCopper })
    }
  } else if (!sellLabel && context.knownSellCopper != null) {
    prices.push({ label: 'Buyback price', copper: context.knownSellCopper })
  } else if (!sellLabel) {
    const parsed = recoverableSellTokenCopper(sellToken, null)
    if (parsed != null) prices.push({ label: 'Buyback price', copper: parsed })
  }

  return prices
}