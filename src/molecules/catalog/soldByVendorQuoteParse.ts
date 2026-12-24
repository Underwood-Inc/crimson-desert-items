// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import { isNamedFarmOrApiaryOwner, normalizeVendorShop } from './vendorPresentation.ts'

export function parseShopQuoteLabel(label: string): { shop: string; seller: string } {
  const trimmed = label.trim()
  const paren = trimmed.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
  if (paren?.[1] && paren[2]) {
    const shopPart = paren[1].trim()
    const sellerPart = paren[2].trim()
    if (/^Tavern$/i.test(shopPart)) {
      return { shop: trimmed, seller: sellerPart }
    }
    if (/^(?:Cook|Smuggler)$/i.test(shopPart)) {
      return { shop: shopPart, seller: sellerPart }
    }
    return { shop: shopPart, seller: sellerPart }
  }
  if (isNamedFarmOrApiaryOwner(trimmed)) {
    return { shop: '', seller: trimmed }
  }
  return { shop: trimmed, seller: '' }
}

export function smugglerNormKey(shop: string): string {
  return normalizeVendorShop(shop).replace(/\s*blackmarket$/, ' smuggler')
}

