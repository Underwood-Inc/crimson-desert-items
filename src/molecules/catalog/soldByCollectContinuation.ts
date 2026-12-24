import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { VendorListingRow } from './vendorPresentation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'

export type SoldByCollectContinuation = {
  tokens: string[]
  scrapedQuotes: ScrapedPriceQuote[]
  knownSellCopper: number | null
  extraLines: string[]
  sellerReadableShops: ReadonlyMap<string, string>
  vendorShopAliases: ReadonlyMap<string, string>
  vendorFullLines: string[]
  separated: string[]
  lines: string[]
  pairedStored: VendorListingRow[]
  fullPaired: VendorListingRow[]
  storedPairs: VendorListingRow[]
  trustByOwner: Map<string, string>
  proseLines: string[]
  orphanPriceCoppers: number[]
  sellCopper: number | null
  vendorQuotes: ScrapedPriceQuote[]
  readableBySeller: Map<string, string>
  fullCatalogLines: string[]
  catalogLinePool: string[]
  globalAfterRequirement?: string
  globalOnceYouKnow?: string
  globalVendorWindow?: string | null
  requirementBySeller: Map<string, string>
  attachedRequirements: Set<string>
  byShop: Map<string, SoldByVendorRow>
  vendors: SoldByVendorRow[]
  upsertVendorRow: (seller: string, shop: string, copper: number, requirement?: string) => void
  mergeDuplicateShops: () => void
  attachSellerForShop: (row: SoldByVendorRow) => void
  attachSellersFromStoredCatalog: () => void
  learnGate?: string
}
