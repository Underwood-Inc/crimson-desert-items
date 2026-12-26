import type { CatalogFacetSnapshot } from '../../atoms/catalogFacets.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { RARITY_ORDER, type CharacterFilter, type DlcFilter, type QuestFilter } from '../../atoms/catalogQuery.ts'
import { acquisitionStatusLabel } from './internalCodeLabel.ts'
import { CATALOG_COPY, metricMenuOptions, sortSelectOptions } from './catalogCopy.ts'
import { NO_SLOT_SUBCATEGORY } from './catalogNavigationState.ts'
import { categoryLabel, slotGroupLabel } from './categoryLabels.ts'
export interface FacetSelectOption {
  value: string
  label: string
  imageUrl?: string | null
  missingImageText?: string
  group?: string
}

function countAt(map: ReadonlyMap<string, number>, key: string): number {
  return map.get(key) ?? 0
}

export interface NarrowedFacetLists {
  categories: string[]
  subcategories: string[]
  noSlotCount: number
  rarities: string[]
  metrics: MetricDefinition[]
  characters: CharacterFilter[]
  dlc: DlcFilter[]
  quest: QuestFilter[]
  acquisitionStatuses: Array<'specific_source' | 'generic_taming_only' | 'unknown'>
  usableOn: string[]
}

export function narrowFacetLists(
  all: {
    categories: string[]
    subcategories: string[]
    metrics: MetricDefinition[]
    characters: string[]
    usableOnEquipment: readonly string[]
  },
  snapshot: CatalogFacetSnapshot,
): NarrowedFacetLists {
  const categories = all.categories.filter((key) => countAt(snapshot.counts.category, key) > 0)
  const subcategories = all.subcategories.filter((key) => countAt(snapshot.counts.subcategory, key) > 0)
  const noSlotCount = snapshot.counts.subcategory.get('') ?? 0
  const rarities = RARITY_ORDER.filter((rarity) => countAt(snapshot.counts.rarity, rarity) > 0)
  const metrics = all.metrics.filter((metric) => countAt(snapshot.counts.metric, metric.key) > 0)
  const characters = all.characters.filter(
    (character) => countAt(snapshot.counts.character, character) > 0,
  ) as CharacterFilter[]
  const dlc: DlcFilter[] = ['all']
  if ((snapshot.counts.dlc.get('dlc') ?? 0) > 0) dlc.push('dlc')
  if ((snapshot.counts.dlc.get('base') ?? 0) > 0) dlc.push('base')
  const quest: QuestFilter[] = ['all']
  if ((snapshot.counts.quest.get('quest') ?? 0) > 0) quest.push('quest')
  if ((snapshot.counts.quest.get('other') ?? 0) > 0) quest.push('other')
  const acquisitionStatuses = (['specific_source', 'generic_taming_only', 'unknown'] as const).filter(
    (status) => countAt(snapshot.counts.acquisitionStatus, status) > 0,
  )
  const usableOn = [...all.usableOnEquipment].filter(
    (equipment) => countAt(snapshot.counts.usableOn, equipment) > 0,
  )
  return {
    categories,
    subcategories,
    noSlotCount,
    rarities,
    metrics,
    characters,
    dlc,
    quest,
    acquisitionStatuses,
    usableOn,
  }
}

export function buildNarrowedFilterSelects(input: {
  lists: NarrowedFacetLists
  categoryImages?: Record<string, string | null>
  categoryImageUrl?: (icon: string | null) => string | null
  snapshot: CatalogFacetSnapshot
}) {
  const { lists, snapshot } = input
  const withCount = (label: string, count: number) =>
    count > 0 ? `${label} (${count})` : label

  return {
    category: [
      { value: 'all', label: CATALOG_COPY.allCategories },
      ...lists.categories.map((category) => {
        const icon = input.categoryImages?.[category] ?? null
        const count = countAt(snapshot.counts.category, category)
        return {
          value: category,
          label: withCount(categoryLabel(category), count),
          imageUrl: input.categoryImageUrl ? input.categoryImageUrl(icon) : null,
          missingImageText: icon ? undefined : CATALOG_COPY.noCategoryImage,
        } satisfies FacetSelectOption
      }),
    ],
    subcategory: [
      { value: 'all', label: 'All subcategories' },
      ...(lists.noSlotCount > 0
        ? [
            {
              value: NO_SLOT_SUBCATEGORY,
              label: withCount(slotGroupLabel(null), lists.noSlotCount),
            },
          ]
        : []),
      ...lists.subcategories.map((subcategory) => ({
        value: subcategory,
        label: withCount(subcategory, countAt(snapshot.counts.subcategory, subcategory)),
      })),
    ],
    rarity: [
      { value: 'all', label: 'All rarities' },
      ...lists.rarities.map((rarity) => ({
        value: rarity,
        label: withCount(rarity, countAt(snapshot.counts.rarity, rarity)),
      })),
      ...((snapshot.counts.rarity.get('') ?? 0) > 0
        ? [
            {
              value: 'unrated',
              label: withCount(CATALOG_COPY.unrated, snapshot.counts.rarity.get('') ?? 0),
            },
          ]
        : []),
    ],
    character: [
      { value: 'all', label: 'All characters' },
      ...(lists.characters.includes('Kliff')
        ? [{ value: 'Kliff', label: withCount('Kliff', countAt(snapshot.counts.character, 'Kliff')) }]
        : []),
      ...(lists.characters.includes('Damiane')
        ? [
            {
              value: 'Damiane',
              label: withCount('Damiane', countAt(snapshot.counts.character, 'Damiane')),
            },
          ]
        : []),
      ...(lists.characters.includes('Oongka')
        ? [{ value: 'Oongka', label: withCount('Oongka', countAt(snapshot.counts.character, 'Oongka')) }]
        : []),
      ...((snapshot.counts.character.get('__unrestricted__') ?? 0) > 0
        ? [
            {
              value: 'unrestricted',
              label: withCount(
                'Unrestricted',
                snapshot.counts.character.get('__unrestricted__') ?? 0,
              ),
            },
          ]
        : []),
    ],
    dlc: [
      { value: 'all', label: 'All items' },
      ...(lists.dlc.includes('dlc')
        ? [{ value: 'dlc', label: withCount('DLC only', snapshot.counts.dlc.get('dlc') ?? 0) }]
        : []),
      ...(lists.dlc.includes('base')
        ? [{ value: 'base', label: withCount('Base game', snapshot.counts.dlc.get('base') ?? 0) }]
        : []),
    ],
    quest: [
      { value: 'all', label: 'All items' },
      ...(lists.quest.includes('quest')
        ? [
            {
              value: 'quest',
              label: withCount('Quest rewards', snapshot.counts.quest.get('quest') ?? 0),
            },
          ]
        : []),
      ...(lists.quest.includes('other')
        ? [
            {
              value: 'other',
              label: withCount('Not quest rewards', snapshot.counts.quest.get('other') ?? 0),
            },
          ]
        : []),
    ],
    acquisitionStatus: [
      { value: 'all', label: CATALOG_COPY.allAcquisitionStatuses },
      ...lists.acquisitionStatuses.map((status) => ({
        value: status,
        label: withCount(
          acquisitionStatusLabel(status),
          countAt(snapshot.counts.acquisitionStatus, status),
        ),
      })),
    ],
    usableOn: [
      { value: 'all', label: CATALOG_COPY.allUsableOnEquipment },
      ...lists.usableOn.map((equipment) => ({
        value: equipment,
        label: withCount(equipment, countAt(snapshot.counts.usableOn, equipment)),
      })),
    ],
    value: [
      { value: 'base', label: 'Base' },
      { value: 'max', label: 'Max refined' },
    ],
    direction: [
      { value: 'desc', label: 'Highest first' },
      { value: 'asc', label: 'Lowest first' },
    ],
  }
}

export function buildNarrowedMetricOptions(metrics: MetricDefinition[]): FacetSelectOption[] {
  return metricMenuOptions(metrics)
}

export function buildNarrowedSortOptions(metrics: MetricDefinition[]): FacetSelectOption[] {
  return sortSelectOptions(metrics)
}