import type { ListItem } from '../../atoms/catalogList.ts'
import type { FuzzyTermUsage } from './nameWordFuzzy.ts'

export function fuzzyMatchPenalty(item: ListItem, fuzzyTermsUsed: readonly FuzzyTermUsage[]): number {
  if (fuzzyTermsUsed.length === 0) return 0
  const haystack = `${item.name} ${item.id}`.toLowerCase()
  let penalty = 0
  for (const { term } of fuzzyTermsUsed) {
    if (!haystack.includes(term.toLowerCase())) {
      penalty += 1
    }
  }
  return penalty
}

export function sortItemsByFuzzyRank(
  items: ListItem[],
  fuzzyTermsUsed: readonly FuzzyTermUsage[],
): ListItem[] {
  if (fuzzyTermsUsed.length === 0) return items
  return [...items].sort((left, right) => {
    const leftPenalty = fuzzyMatchPenalty(left, fuzzyTermsUsed)
    const rightPenalty = fuzzyMatchPenalty(right, fuzzyTermsUsed)
    if (leftPenalty !== rightPenalty) return leftPenalty - rightPenalty
    return left.name.localeCompare(right.name)
  })
}