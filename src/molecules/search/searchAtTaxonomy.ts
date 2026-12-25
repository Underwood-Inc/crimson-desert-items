import { categoryLabel } from '../catalog/categoryLabels.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { AtFacet, AtFacetKind, AtSuggestion } from './atSuggestions.ts'
import { formatAtInsert, normalizeAtToken } from './parseSearchQuery.ts'

/** Maps normalized @-alias tokens to catalog category keys. */
export const CATEGORY_AT_ALIASES: Readonly<Record<string, string>> = {
  abyss: 'abyss_gear',
  abyssgear: 'abyss_gear',
  accessory: 'accessories',
  accessories: 'accessories',
  ammo: 'ammunition',
  ammunition: 'ammunition',
  armor: 'armor',
  armors: 'armor',
  consumable: 'consumables',
  consumables: 'consumables',
  material: 'materials',
  materials: 'materials',
  misc: 'miscellaneous',
  miscellaneous: 'miscellaneous',
  mount: 'mounts',
  mounts: 'mounts',
  mountgear: 'mount_gear',
  pet: 'pets',
  pets: 'pets',
  shield: 'shields',
  shields: 'shields',
  tool: 'tools',
  tools: 'tools',
  weapon: 'weapons',
  weapons: 'weapons',
}

export type VirtualAtTagKey =
  | 'fish'
  | 'fishing'
  | 'food'
  | 'potion'
  | 'recipe'
  | 'blueprint'
  | 'quest'

export interface VirtualAtTag {
  key: VirtualAtTagKey
  label: string
  aliases: string[]
  insertToken: string
}

export const VIRTUAL_AT_TAGS: readonly VirtualAtTag[] = [
  {
    key: 'fish',
    label: 'Fish',
    aliases: ['fish', 'fishes', 'seafood'],
    insertToken: 'fish',
  },
  {
    key: 'fishing',
    label: 'Fishing gear',
    aliases: ['fishing', 'fishingrod', 'fishingrods'],
    insertToken: 'fishing',
  },
  {
    key: 'food',
    label: 'Food (consumables)',
    aliases: ['food', 'foods', 'meal', 'meals'],
    insertToken: 'food',
  },
  {
    key: 'potion',
    label: 'Potions (alchemy consumables)',
    aliases: ['potion', 'potions', 'elixir', 'elixirs', 'alchemy'],
    insertToken: 'potions',
  },
  {
    key: 'recipe',
    label: 'Recipes',
    aliases: ['recipe', 'recipes'],
    insertToken: 'recipes',
  },
  {
    key: 'blueprint',
    label: 'Blueprints',
    aliases: ['blueprint', 'blueprints'],
    insertToken: 'blueprints',
  },
  {
    key: 'quest',
    label: 'Quest rewards',
    aliases: ['quest', 'quests', 'questreward', 'questrewards'],
    insertToken: 'quest',
  },
]

const VIRTUAL_BY_NORMALIZED = new Map<string, VirtualAtTag>()
for (const tag of VIRTUAL_AT_TAGS) {
  for (const alias of tag.aliases) {
    VIRTUAL_BY_NORMALIZED.set(normalizeAtToken(alias), tag)
  }
}

export function resolveCategoryAtAlias(normalized: string): string | null {
  return CATEGORY_AT_ALIASES[normalized] ?? null
}

export function resolveVirtualAtTag(normalized: string): VirtualAtTag | null {
  return VIRTUAL_BY_NORMALIZED.get(normalized) ?? null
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
    const aliasSet = new Set<string>([category, label])
    for (const [alias, key] of Object.entries(CATEGORY_AT_ALIASES)) {
      if (key === category) aliasSet.add(alias)
    }
    facets.push({
      kind: 'category',
      value: category,
      label,
      aliases: [...aliasSet],
    })
  }

  for (const tag of VIRTUAL_AT_TAGS) {
    facets.push({
      kind: 'category',
      value: tag.insertToken,
      label: tag.label,
      aliases: tag.aliases,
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
      aliases: [tier, `tier ${tier}`, `t${tier.replace(/^t/i, '')}`],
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

const KIND_LABELS: Record<AtFacetKind, string> = {
  category: 'Category',
  metric: 'Metric',
  subcategory: 'Subcategory',
  rarity: 'Rarity',
  tier: 'Tier',
  character: 'Character',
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