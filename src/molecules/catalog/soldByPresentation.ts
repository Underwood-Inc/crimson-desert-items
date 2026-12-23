import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper } from './craftingCost.ts'
import { toCopper } from './currency.ts'
import type { SectionEntry, SectionPresentation } from './sectionView.ts'
import {
  expandShopLabel,
  normalizeVendorShop,
  pairVendorTokens,
  type VendorListingRow,
} from './vendorPresentation.ts'

function pricedRowsFromDuplicateTokens(tokens: string[]): VendorListingRow[] {
  const rows: VendorListingRow[] = []
  for (let index = 0; index < tokens.length - 2; index += 1) {
    const seller = (tokens[index] ?? '').trim()
    const shopToken = (tokens[index + 1] ?? '').trim()
    if (!seller || seller !== shopToken) continue
    let priceIndex = index + 2
    const between = (tokens[priceIndex] ?? '').trim()
    if (/^Trust\s+\d+\s+with\b/i.test(between)) priceIndex += 1
    const priceToken = tokens[priceIndex] ?? ''
    const copper = bareStoredPriceToCopper(priceToken)
    if (copper == null) continue
    rows.push({
      seller,
      shop: expandShopLabel(shopToken, seller),
      priceText: priceToken,
      priceLabel: 'Buy from vendor',
    })
  }
  return rows
}

function sellerForStreetVendorFromTokens(tokens: string[], shop: string): string {
  const numberMatch = shop.match(/Street Vendor #(\d+)/i)
  if (!numberMatch) return ''
  const number = numberMatch[1]
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? ''
    const short = token.match(/^South\s*(\d+)\s*StreetVendor$/i)
    if (short?.[1] !== number) continue
    for (let back = index - 1; back >= 0; back -= 1) {
      const prev = (tokens[back] ?? '').trim()
      if (!prev || /^Street Vendor$/i.test(prev)) continue
      if (/StreetVendor$/i.test(prev)) break
      if (/^[A-Z]/.test(prev) && prev.length <= 32 && !/^Trust\b/i.test(prev)) return prev
    }
    for (let forward = index + 1; forward < tokens.length; forward += 1) {
      const next = (tokens[forward] ?? '').trim()
      if (/^Street Vendor$/i.test(next)) break
      if (/StreetVendor$/i.test(next)) continue
      if (isBarePriceToken(next)) break
      if (/^[A-Z]/.test(next) && next.length <= 32 && !/^Trust\b/i.test(next)) return next
    }
  }
  return ''
}

function isBarePriceToken(token: string): boolean {
  return bareStoredPriceToCopper(token) != null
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
  requirement?: string
}

function parseShopQuoteLabel(label: string): { shop: string; seller: string } {
  const trimmed = label.trim()
  const paren = trimmed.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
  if (paren?.[1] && paren[2]) {
    return { shop: paren[1].trim(), seller: paren[2].trim() }
  }
  return { shop: trimmed, seller: '' }
}

function resolveScrapedVendorRow(
  scrapedShop: string,
  storedPairs: VendorListingRow[],
  copper: number,
): { seller: string; shop: string } {
  const seller = sellerForShop(scrapedShop, storedPairs, copper)
  if (seller) {
    for (const stored of storedPairs) {
      if (stored.seller.trim() !== seller) continue
      return { seller, shop: expandShopLabel(stored.shop, seller) }
    }
  }
  const scrapedNorm = scrapedShop.trim().toLowerCase()
  for (const stored of storedPairs) {
    const storedSeller = stored.seller.trim()
    if (!storedSeller) continue
    const expanded = expandShopLabel(stored.shop, storedSeller)
    if (
      scrapedNorm === 'equipment shop' &&
      /equipment shop/i.test(expanded)
    ) {
      return { seller: storedSeller, shop: expanded }
    }
  }
  return { seller, shop: scrapedShop }
}

function sellerForShop(shop: string, stored: VendorListingRow[], priceCopper?: number | null): string {
  const key = normalizeVendorShop(shop)
  if (priceCopper != null) {
    for (const row of stored) {
      if (!row.seller.trim() || !row.priceText) continue
      const copper = bareStoredPriceToCopper(row.priceText)
      if (copper !== priceCopper) continue
      const expanded = expandShopLabel(row.shop, row.seller)
      if (normalizeVendorShop(expanded) === key || normalizeVendorShop(row.shop) === key) {
        return row.seller.trim()
      }
    }
  }
  for (const row of stored) {
    const expanded = expandShopLabel(row.shop, row.seller)
    if (normalizeVendorShop(expanded) === key && row.seller.trim()) return row.seller.trim()
  }
  for (const row of stored) {
    if (row.seller.trim() && normalizeVendorShop(row.shop) === key) return row.seller.trim()
  }
  const streetMatch = shop.match(/Street Vendor #(\d+)/i)
  if (streetMatch) {
    for (const row of stored) {
      if (!row.seller.trim()) continue
      const num = row.shop.trim().match(/(?:South|North|Desert)\s*(\d+)\s*StreetVendor/i)?.[1]
      if (num === streetMatch[1]) return row.seller.trim()
    }
  }
  return ''
}

function pushUniquePrice(row: SoldByVendorRow, label: string, copper: number) {
  if (row.prices.some((price) => price.label === label && price.copper === copper)) return
  row.prices.push({ label, copper })
}

export function vendorPriceLabel(
  copper: number,
  sellCopper: number | null,
  shop: string,
  quoteKind: 'vendor' | 'sell' = 'vendor',
): string {
  if (quoteKind === 'sell') return 'Sell price'
  if (/equipment shop/i.test(shop)) {
    if (sellCopper == null || copper > Math.max(sellCopper * 5, 500)) return 'Buyback price'
  }
  return 'Buy from vendor'
}

function normalizeSellerShop(seller: string, shop: string): { seller: string; shop: string } {
  const s = seller.trim()
  const sh = shop.trim()
  if (!sh) return { seller: s, shop: '' }
  if (!s) return { seller: '', shop: sh }
  if (s.toLowerCase() === sh.toLowerCase()) return { seller: s, shop: '' }
  if (normalizeVendorShop(s) === normalizeVendorShop(sh)) return { seller: s, shop: '' }
  return { seller: s, shop: sh }
}

function sortPrices(prices: LabeledVendorPrice[]): LabeledVendorPrice[] {
  const order = (label: string) =>
    label === 'Sell price' ? 0 : label === 'Buyback price' ? 1 : label === 'Buy from vendor' ? 2 : 3
  return [...prices].sort((a, b) => order(a.label) - order(b.label) || a.copper - b.copper)
}

function isSkippableProseLine(line: string): boolean {
  const text = line.trim()
  if (!text) return true
  if (/^show all\s+\d+\s+vendors?$/i.test(text)) return true
  if (/^Trust\s+\d+\s+with\b/i.test(text)) return true
  if (/^(Street Vendor|Southern Street Vendor|Northern Street Vendor|Desert Street Vendor)$/i.test(text)) {
    return true
  }
  return false
}

export function collectSoldByRows(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const separated = expandStoredSeparators(tokens)
  const { lines, vendors: pairedStored } = pairVendorTokens(separated)
  const storedPairs = [
    ...pairedStored,
    ...pricedRowsFromDuplicateTokens(separated).filter(
      (row) =>
        !pairedStored.some(
          (existing) =>
            existing.seller === row.seller &&
            existing.priceText === row.priceText &&
            normalizeVendorShop(expandShopLabel(existing.shop, existing.seller)) ===
              normalizeVendorShop(row.shop),
        ),
    ),
  ]
  const trustByOwner = new Map<string, string>()
  for (const line of lines) {
    const parts = line.includes(' · ') ? line.split(' · ').map((part) => part.trim()) : [line.trim()]
    for (const part of parts) {
      const trust = part.match(/^Trust\s+(\d+)\s+with\s+(.+)$/i)
      if (trust?.[2]) trustByOwner.set(trust[2].trim().toLowerCase(), part)
    }
  }
  const proseLines = lines.filter((line) => !isSkippableProseLine(line))

  const sellFromScraped = scrapedQuotes.filter((quote) => quote.kind === 'sell')
  let sellCopper: number | null = null
  if (sellFromScraped.length > 0) {
    const values = sellFromScraped.map((quote) => toCopper(quote.value, quote.currency))
    if (values.every((value) => value === values[0])) sellCopper = values[0] ?? null
  }
  if (sellCopper == null && knownSellCopper != null) sellCopper = knownSellCopper

  const vendorQuotes = scrapedQuotes.filter((quote) => quote.kind === 'vendor')
  const byShop = new Map<string, SoldByVendorRow>()

  for (const quote of vendorQuotes) {
    const parsed = parseShopQuoteLabel(quote.label)
    const copper = toCopper(quote.value, quote.currency)
    const resolved =
      parsed.seller.length > 0
        ? { seller: parsed.seller, shop: parsed.shop }
        : resolveScrapedVendorRow(parsed.shop, storedPairs, copper)
    const seller =
      resolved.seller || sellerForStreetVendorFromTokens(separated, resolved.shop)
    const shop = resolved.shop
    const key = normalizeVendorShop(shop)
    const row = byShop.get(key) ?? { seller, shop, prices: [] }
    if (seller && !row.seller) row.seller = seller
    row.shop = shop
    const label = vendorPriceLabel(copper, sellCopper, shop, 'vendor')
    pushUniquePrice(row, label, copper)
    byShop.set(key, row)
  }

  for (const stored of storedPairs) {
    const seller = stored.seller.trim()
    const shop = expandShopLabel(stored.shop, seller)
    const key = normalizeVendorShop(shop)
    if (byShop.has(key)) continue
    if (stored.priceText) {
      const copper = bareStoredPriceToCopper(stored.priceText)
      if (copper == null) continue
      if (sellCopper != null && copper === sellCopper && vendorQuotes.length > 0) continue
      const label = vendorPriceLabel(copper, sellCopper, shop, 'vendor')
      const row: SoldByVendorRow = { seller, shop, prices: [] }
      pushUniquePrice(row, label, copper)
      byShop.set(key, row)
      continue
    }
    if (vendorQuotes.length > 0) continue
    byShop.set(key, { seller, shop, prices: [] })
  }

  let vendors = [...byShop.values()]

  for (const stored of storedPairs) {
    const seller = stored.seller.trim()
    if (!seller) continue
    const shop = expandShopLabel(stored.shop, seller)
    const key = normalizeVendorShop(shop)
    const row = vendors.find((entry) => normalizeVendorShop(entry.shop) === key)
    if (row && !row.seller) row.seller = seller
  }

  for (const row of vendors) {
    const req =
      trustByOwner.get(row.seller.trim().toLowerCase()) ??
      trustByOwner.get(row.shop.trim().toLowerCase())
    if (req) row.requirement = req
  }

  if (
    sellCopper != null &&
    !vendors.some((row) => row.prices.some((price) => price.label === 'Sell price'))
  ) {
    const sellLabels = sellFromScraped.map((quote) => quote.label)
    let attached = false
    for (const sellLabel of sellLabels) {
      const key = normalizeVendorShop(parseShopQuoteLabel(sellLabel).shop)
      const row = vendors.find((entry) => normalizeVendorShop(entry.shop) === key)
      if (row) {
        row.prices.unshift({ label: 'Sell price', copper: sellCopper })
        attached = true
        break
      }
    }
    if (!attached) {
      const buyMatch = vendors.find((row) =>
        row.prices.some(
          (price) => price.copper === sellCopper && price.label === 'Buy from vendor',
        ),
      )
      const buybackMatch = vendors.find((row) =>
        row.prices.some((price) => price.label === 'Buyback price'),
      )
      const namedHost = vendors.find((row) => row.seller.trim().length > 0)
      const sellHost = buyMatch ?? buybackMatch ?? namedHost
      if (sellHost) sellHost.prices.unshift({ label: 'Sell price', copper: sellCopper })
      else {
        vendors.unshift({
          seller: '',
          shop: '',
          prices: [{ label: 'Sell price', copper: sellCopper }],
        })
      }
    }
  }

  const coveredShops = new Set(
    vendors.flatMap((row) => {
      const keys = [normalizeVendorShop(row.shop)]
      if (row.seller) keys.push(normalizeVendorShop(row.seller))
      return keys
    }),
  )
  const filteredProse = proseLines.filter((line) => {
    const trimmed = line.trim()
    const atMatch = trimmed.match(/^(.+?)\s+at\s+(.+)$/i)
    if (atMatch?.[2]) {
      const shopKey = normalizeVendorShop(atMatch[2].trim())
      if (coveredShops.has(shopKey)) return false
    }
    const expanded = expandShopLabel(trimmed, trimmed)
    if (expanded !== trimmed && coveredShops.has(normalizeVendorShop(expanded))) return false
    for (const row of vendors) {
      if (row.seller && trimmed.toLowerCase() === row.seller.trim().toLowerCase()) return false
    }
    if (/street vendor$/i.test(trimmed) && vendors.length > 0) return false
    return true
  })

  vendors = vendors
    .map((row) => {
      const display = normalizeSellerShop(row.seller, row.shop)
      return {
        ...row,
        seller: display.seller,
        shop: display.shop,
        prices: sortPrices(row.prices),
      }
    })
    .sort((a, b) => {
      const aShop = a.shop || a.seller
      const bShop = b.shop || b.seller
      return aShop.localeCompare(bShop)
    })

  const splitProse = filteredProse.flatMap((line) => {
    if (!line.includes(' · ')) return [line]
    return line
      .split(' · ')
      .map((part) => part.trim())
      .filter(Boolean)
  })
  const displayProse = splitProse.filter((line) => bareStoredPriceToCopper(line.trim()) == null)

  return { proseLines: displayProse, sellCopper, vendors }
}

export function presentSoldBySection(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
): SectionPresentation {
  const { proseLines, vendors } = collectSoldByRows(tokens, scrapedQuotes, knownSellCopper)
  const entries: SectionEntry[] = []
  for (const line of proseLines) entries.push({ kind: 'line', text: line })

  for (const row of vendors) {
    entries.push({
      kind: 'vendor',
      seller: row.seller,
      shop: row.shop,
      requirement: row.requirement,
      prices: row.prices.map((price) => ({
        label: price.label,
        priceText: String(price.copper),
        currency: 'copper' as const,
      })),
    })
  }

  return { chips: [], storedLines: proseLines, unsplittable: [], entries }
}