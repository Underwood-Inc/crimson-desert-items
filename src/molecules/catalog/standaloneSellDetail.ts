import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { recoverableSellLabelJustified } from './recoverableTokenScale.ts'
import type { RestoredSection } from '../../atoms/restoredTypes.ts'

function recoverableSectionShowsSell(
  section: RestoredSection | undefined,
  knownSellCopper: number | null,
): boolean {
  if (!section || knownSellCopper == null) return false
  return section.lineTokens.some((token) => {
    if (typeof token === 'number') {
      return Math.round(token) === knownSellCopper
    }
    return recoverableSellLabelJustified(token.trim(), knownSellCopper)
  })
}

/** Scraped/stored sell on item detail when Sold By / restored chips do not already show it. */
export function shouldPresentStandaloneSellPrice(
  cannotSell: boolean,
  storedSellPrice: string | number | null,
  sectionTitles: ReadonlySet<string>,
  knownSellCopper: number | null,
  recoverableSection?: RestoredSection,
): boolean {
  if (cannotSell || knownSellCopper == null) return false
  if (sectionTitles.has('Sold By')) return false
  if (bareStoredPriceToCopper(storedSellPrice) != null) return false
  if (recoverableSectionShowsSell(recoverableSection, knownSellCopper)) return false
  return true
}