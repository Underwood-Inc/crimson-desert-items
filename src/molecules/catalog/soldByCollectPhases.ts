import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'
import { collectSoldByRowsPhaseBuild } from './soldByCollectPhasesBuild.ts'
import { collectSoldByRowsPhaseRefine } from './soldByCollectPhasesRefine.ts'

export function collectSoldByRowsPhaseOne(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[],
  sellerReadableShops: ReadonlyMap<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  vendorFullLines: string[],
): SoldByCollectContinuation {
  const mid = collectSoldByRowsPhaseBuild(
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
  )
  return collectSoldByRowsPhaseRefine(mid)
}
