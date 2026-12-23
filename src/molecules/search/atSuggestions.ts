import { categoryLabel } from '../catalog/categoryLabels.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { formatAtInsert, normalizeAtToken } from './parseSearchQuery.ts'

export type AtFacetKind =
  | 'category'
  | 'metric'
  | 'subcategory'
  | 'rarity'
  | 'tier'
  | 'character'

export interface AtFacet {
  kind: AtFacetKind
  value: string
  label: string
  aliases: string[]
}

export interface AtSuggestion {
  id: string
  label: string
  detail: string
  insertText: string
}

const KIND_LABELS: Record<AtFacetKind, string> = {
  category: 'Category',
  metric: 'Metric',
  subcategory: 'Subcategory',
  rarity: 'Rarity',
  tier: 'Tier',
  character: 'Character',
}

export function buildAtFacets(input: {
  categories: string[]
  subcategories: string[]
  metrics: MetricDefinition[]
  rarities: string[]
  tiers: string[]
  characters: string[]
}): AtFacet[] {
  const facets: AtFacet[] = []

  for (const category of input.categories) {
    const label = categoryLabel(category)
    facets.push({
      kind: 'category',
      value: category,
      label,
      aliases: [category, label],
    })
  }

  for (const metric of input.metrics) {
    facets.push({
      kind: 'metric',
      value: metric.key,
      label: metric.label,
      aliases: [metric.key, metric.label],
    })
  }

  for (const subcategory of input.subcategories) {
    facets.push({
      kind: 'subcategory',
      value: subcategory,
      label: subcategory,
      aliases: [subcategory],
    })
  }

  for (const rarity of input.rarities) {
    facets.push({
      kind: 'rarity',
      value: rarity,
      label: rarity,
      aliases: [rarity],
    })
  }

  for (const tier of input.tiers) {
    facets.push({
      kind: 'tier',
      value: tier,
      label: tier,
      aliases: [tier, `tier ${tier}`],
    })
  }

  for (const character of input.characters) {
    facets.push({
      kind: 'character',
      value: character,
      label: character,
      aliases: [character],
    })
  }

  return facets
}

export function suggestAtFacets(
  facets: AtFacet[],
  typed: string,
  limit = 12,
): AtSuggestion[] {
  const needle = normalizeAtToken(typed)
  const ranked = facets
    .map((facet) => {
      const aliases = facet.aliases.map(normalizeAtToken).filter(Boolean)
      const exact = needle.length > 0 && aliases.some((alias) => alias === needle)
      const prefix = needle.length === 0 || aliases.some((alias) => alias.startsWith(needle))
      if (!prefix) return null
      const score = exact ? 0 : 1
      return { facet, score }
    })
    .filter((entry): entry is { facet: AtFacet; score: number } => entry != null)
    .sort((left, right) => {
      if (left.score !== right.score) return left.score - right.score
      return left.facet.label.localeCompare(right.facet.label)
    })

  const seen = new Set<string>()
  const suggestions: AtSuggestion[] = []
  for (const entry of ranked) {
    const id = `${entry.facet.kind}:${entry.facet.value}`
    if (seen.has(id)) continue
    seen.add(id)
    const insertValue =
      entry.facet.kind === 'category' || entry.facet.kind === 'metric'
        ? entry.facet.value
        : entry.facet.label
    suggestions.push({
      id,
      label: entry.facet.label,
      detail: KIND_LABELS[entry.facet.kind],
      insertText: formatAtInsert(insertValue),
    })
    if (suggestions.length >= limit) break
  }
  return suggestions
}

export function facetMatchesExactly(facets: AtFacet[], typed: string): boolean {
  const needle = normalizeAtToken(typed)
  if (!needle) return false
  return facets.some((facet) =>
    facet.aliases.some((alias) => normalizeAtToken(alias) === needle),
  )
}
