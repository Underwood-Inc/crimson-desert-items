import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectTypes.ts'
import { collectSoldByRowsPhaseOne } from './soldByCollectPhases.ts'
import { collectSoldByRowsPhaseTwo } from './soldByCollectPhasesFinalize.ts'

export type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectTypes.ts'
export { vendorPriceLabel } from './soldByVendorPriceCore.ts'

export function collectSoldByRows(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[] = [],
  sellerReadableShops: ReadonlyMap<string, string> = new Map(),
  vendorShopAliases: ReadonlyMap<string, string> = new Map(),
  vendorFullLines: string[] = [],
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const ctx = collectSoldByRowsPhaseOne(
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
  )
  return collectSoldByRowsPhaseTwo(ctx)
}
