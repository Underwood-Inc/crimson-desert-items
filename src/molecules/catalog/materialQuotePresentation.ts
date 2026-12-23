import type { MaterialCostLine } from './craftingCost.ts'
import { dedupeListedQuotes } from './dedupeListedQuotes.ts'

export function materialSellMatchesListed(line: MaterialCostLine): boolean {
  const listedOnly = dedupeListedQuotes(line.listedQuotes)
  const listedCopper = listedOnly.length === 1 ? listedOnly[0]?.value : null
  return (
    line.sellCopper != null &&
    listedCopper != null &&
    line.sellCopper === listedCopper &&
    line.copperVendorUnit == null
  )
}