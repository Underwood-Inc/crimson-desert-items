import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, isBarePrice } from './craftingCost.ts'
import { toCopper } from './currency.ts'
import type { SectionEntry, SectionPresentation } from './sectionView.ts'
import {
  expandShopLabel,
  normalizeVendorShop,
  pairVendorTokens,
  SOLD_BY_CONTEXT_TAGS,
  type VendorListingRow,
} from './vendorPresentation.ts'

function tokenIsShopLine(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || SOLD_BY_CONTEXT_TAGS.has(trimmed)) return false
  return /shop|equipment|smuggler|vendor|provisioner|merchant|fishing dock|consumables|workshop|grocer|office|outfitter|contribution|apiary owner|fishing/i.test(
    trimmed,
  )
}

function expandStoredSeparators(tokens: string[]): string[] {
  return tokens.flatMap((token) => {
    if (!token.includes(' · ')) return [token]
    const parts = token.split(' · ').map((part) => part.trim()).filter(Boolean)
    return parts.length > 1 ? parts : [token]
  })
}

export interface LabeledVendorPrice {
  label: string
  copper: number
}

export interface SoldByVendorRow {
  seller: string
  shop: string
  prices: LabeledVendorPrice[]
}

function sellerForShop(shop: string, stored: VendorListingRow[], priceCopper?: number | null): string {
  const key = normalizeVendorShop(shop)
  if (priceCopper != null) {
    for (const row of stored) {
      if (!row.seller.trim() || !row.priceText) continue
      const copper = bareStoredPriceToCopper(row.priceText)
      if (copper !== priceCopper) continue
      const expanded = expandShopLabel(row.shop, row.shop)
      if (normalizeVendorShop(expanded) === key || normalizeVendorShop(row.shop) === key) {
        return row.seller.trim()
      }
    }
  }
  for (const row of stored) {
    const expanded = expandShopLabel(row.shop, row.shop)
    if (normalizeVendorShop(expanded) === key && row.seller.trim()) return row.seller.trim()
  }
  for (const row of stored) {
    if (row.seller.trim() && normalizeVendorShop(row.shop) === key) return row.seller.trim()
  }
  const streetMatch = shop.match(/Street Vendor #(\d+)/i)
  if (streetMatch) {
    for (const row of stored) {
      if (!row.seller.trim()) continue
      const short = row.shop.trim()
      const num = short.match(/(?:South|North|Desert)\s*(\d+)\s*StreetVendor/i)?.[1]
      if (num === streetMatch[1]) return row.seller.trim()
    }
  }
  return ''
}

function pushUniquePrice(row: SoldByVendorRow, label: string, copper: number) {
  if (row.prices.some((price) => price.label === label && price.copper === copper)) return
  row.prices.push({ label, copper })
}

function rowKey(seller: string, shop: string): string {
  return `${normalizeVendorShop(shop)}|${seller.trim().toLowerCase()}`
}

export function collectSoldByRows(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const separated = expandStoredSeparators(tokens)
  const { lines, vendors: storedPairs } = pairVendorTokens(separated)
  const proseLines = lines.filter((line) => {
    const text = line.trim()
    if (!text || isBarePrice(text)) return false
    return true
  })

  const byKey = new Map<string, SoldByVendorRow>()

  const sellFromScraped = scrapedQuotes.filter((quote) => quote.kind === 'sell')
  let sellCopper: number | null = null
  if (sellFromScraped.length > 0) {
    const values = sellFromScraped.map((quote) => toCopper(quote.value, quote.currency))
    if (values.every((value) => value === values[0])) sellCopper = values[0] ?? null
  }
  if (sellCopper == null && knownSellCopper != null) sellCopper = knownSellCopper

  const vendorQuotes = scrapedQuotes.filter((quote) => quote.kind === 'vendor')

  for (const stored of storedPairs) {
    const seller = stored.seller.trim()
    const shop = expandShopLabel(stored.shop, seller || stored.shop)
    if (!stored.priceText) {
      if (!shop) continue
      const key = rowKey(seller, shop)
      if (!byKey.has(key)) byKey.set(key, { seller, shop, prices: [] })
      continue
    }
    const copper = bareStoredPriceToCopper(stored.priceText)
    if (copper == null) continue
    if (sellCopper != null && copper === sellCopper) continue
    const key = rowKey(seller, shop)
    const existing = byKey.get(key)
    if (existing) {
      if (seller && !existing.seller) existing.seller = seller
      const hasBuy = existing.prices.some((price) => price.label === 'Buy from vendor' && price.copper === copper)
      if (!hasBuy) pushUniquePrice(existing, 'Buy from vendor', copper)
      continue
    }
    const label = sellCopper != null && copper === sellCopper ? 'Sell price' : 'Buy from vendor'
    const row: SoldByVendorRow = { seller, shop: shop || seller, prices: [] }
    pushUniquePrice(row, label, copper)
    byKey.set(key, row)
  }
  for (const quote of vendorQuotes) {
    const shop = quote.label.trim()
    const copper = toCopper(quote.value, quote.currency)
    const seller = sellerForShop(shop, storedPairs, copper)
    const key = rowKey(seller, shop)
    const row = byKey.get(key) ?? { seller, shop, prices: [] }
    if (seller) row.seller = seller
    row.shop = shop
    pushUniquePrice(row, 'Buy from vendor', copper)
    byKey.set(key, row)
  }

  let trailingShop = ''
  let previousToken = ''
  for (const token of separated) {
    const text = token.trim()
    if (!text) continue
    if (isBarePrice(text)) {
      const copper = bareStoredPriceToCopper(text)
      if (copper == null || (sellCopper != null && copper === sellCopper)) continue
      let shopHint = trailingShop
      if (!shopHint && /^Trust\s+\d+\s+with\b/i.test(previousToken)) {
        shopHint = previousToken.replace(/^Trust\s+\d+\s+with\s+/i, '').trim()
      }
      if (!shopHint) {
        previousToken = text
        continue
      }
      const shop = expandShopLabel(shopHint, shopHint)
      const seller = sellerForShop(shop, storedPairs, copper) || (shopHint === shop ? '' : shopHint)
      const alreadyCovered = [...byKey.values()].some(
        (row) =>
          normalizeVendorShop(row.shop) === normalizeVendorShop(shop) &&
          row.prices.some((price) => price.copper === copper),
      )
      if (alreadyCovered) {
        previousToken = text
        continue
      }
      const key = rowKey(seller || shopHint, shop)
      const row = byKey.get(key) ?? { seller: seller || shopHint, shop, prices: [] }
      if (!row.seller) row.seller = seller || shopHint
      row.shop = shop
      pushUniquePrice(row, 'Buy from vendor', copper)
      byKey.set(key, row)
      previousToken = text
      continue
    }
    if (/^Trust\s|^Until\b|^After\b|^Once you\b/i.test(text)) trailingShop = ''
    else if (tokenIsShopLine(text)) trailingShop = text
    previousToken = text
  }

  const mergedVendors = new Map<string, SoldByVendorRow>()
  for (const row of byKey.values()) {
    const shop = expandShopLabel(row.shop, row.seller)
    const key = rowKey(row.seller, shop)
    const existing = mergedVendors.get(key)
    if (!existing) {
      mergedVendors.set(key, { ...row, shop })
      continue
    }
    if (!existing.seller && row.seller) existing.seller = row.seller
    for (const price of row.prices) pushUniquePrice(existing, price.label, price.copper)
  }
  const vendors = [...mergedVendors.values()].sort((a, b) => a.shop.localeCompare(b.shop))

  const sellerNames = new Set(vendors.map((row) => row.seller.trim().toLowerCase()).filter(Boolean))
  const shopNames = new Set(vendors.map((row) => row.shop.trim().toLowerCase()).filter(Boolean))
  const proseDeduped: string[] = []
  const proseSeen = new Set<string>()
  for (const line of proseLines) {
    const expanded = expandShopLabel(line.trim(), line.trim())
    const key = expanded.trim().toLowerCase()
    if (!key || proseSeen.has(key)) continue
    if (sellerNames.has(key)) continue
    if (shopNames.has(key) && !/^(her|dem|cal|pai|del)\s+\d*\s*owner$/i.test(expanded)) continue
    proseSeen.add(key)
    proseDeduped.push(expanded)
  }

  return { proseLines: proseDeduped, sellCopper, vendors }
}

export function presentSoldBySection(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
): SectionPresentation {
  const { proseLines, sellCopper, vendors } = collectSoldByRows(tokens, scrapedQuotes, knownSellCopper)
  const entries: SectionEntry[] = []
  for (const line of proseLines) entries.push({ kind: 'line', text: line })

  if (sellCopper != null && !vendors.some((row) => row.prices.some((price) => price.label === 'Sell price' && price.copper === sellCopper))) {
    entries.push({
      kind: 'vendor',
      seller: '',
      shop: '',
      prices: [{ label: 'Sell price', priceText: String(sellCopper), currency: 'copper' }],
    })
  }

  for (const row of vendors) {
    entries.push({
      kind: 'vendor',
      seller: row.seller,
      shop: row.shop,
      prices: row.prices.map((price) => ({
        label: price.label,
        priceText: String(price.copper),
        currency: 'copper' as const,
      })),
    })
  }

  const coveredCopper = new Set<number>()
  for (const row of vendors) {
    for (const price of row.prices) coveredCopper.add(price.copper)
  }
  if (sellCopper != null) coveredCopper.add(sellCopper)
  for (const token of expandStoredSeparators(tokens)) {
    const text = token.trim()
    if (!isBarePrice(text)) continue
    const copper = bareStoredPriceToCopper(text)
    if (copper == null || coveredCopper.has(copper)) continue
    coveredCopper.add(copper)
    const label = sellCopper === copper ? 'Sell price' : 'Buy from vendor'
    entries.push({
      kind: 'vendor',
      seller: '',
      shop: '',
      prices: [{ label, priceText: String(copper), currency: 'copper' }],
    })
  }

  return { chips: [], storedLines: proseLines, unsplittable: [], entries }
}