import type { MaterialCostLine } from './craftingCost.ts'
import { dedupeListedQuotes } from './dedupeListedQuotes.ts'

export function materialLineCostLabel(line: MaterialCostLine): string {
  if (line.lineCost == null) return 'Material line cost: unknown'
  if (line.basis === 'craft') return 'Material line cost (craft total)'
  if (line.basis === 'buy') {
    return line.quantity > 1
      ? `Material line cost (buy total, ${line.quantity} × unit)`
      : 'Material line cost (buy unit)'
  }
  if (line.basis === 'vendor' && line.quantity > 1) {
    return `Material line cost (${line.quantity} × vendor unit)`
  }
  return 'Material line cost (vendor unit)'
}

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