import { FilterPanel } from '../components/FilterPanel.tsx'
import {
  CATALOG_COPY,
  filterSelects,
  metricMenuOptions,
  sortSelectOptions,
} from '../data/catalogCopy.ts'
import { iconUrl } from '../data/format.ts'
import type {
  AcquisitionStatusFilter,
  CharacterFilter,
  ColumnSortKey,
  DlcFilter,
  ItemQuery,
  MetricDefinition,
  QuestFilter,
} from '../data/types.ts'
import { COLUMN_SORT_KEYS } from '../data/types.ts'

interface CatalogFiltersProps {
  query: ItemQuery
  categories: string[]
  subcategories: string[]
  categoryImages: Record<string, string | null>
  metrics: MetricDefinition[]
  onChange: (patch: Partial<ItemQuery>) => void
}

export function CatalogFilters({
  query,
  categories,
  subcategories,
  categoryImages,
  metrics,
  onChange,
}: CatalogFiltersProps) {
  const options = filterSelects({
    categories,
    subcategories,
    categoryImages,
    categoryImageUrl: iconUrl,
  })

  return (
    <FilterPanel
      searchValue={query.search}
      searchPlaceholder={CATALOG_COPY.searchPlaceholder}
      searchHint={CATALOG_COPY.searchHint}
      onSearchChange={(search) => onChange({ search })}
      primarySelects={[
        {
          id: 'category',
          label: CATALOG_COPY.category,
          value: query.category,
          options: options.category,
          menuAlign: 'end',
          avoidSelector: '.group-card',
          onChange: (category) => onChange({ category, subcategory: 'all' }),
        },
        {
          id: 'rarity',
          label: CATALOG_COPY.rarity,
          value: query.rarity,
          options: options.rarity,
          onChange: (rarity) => onChange({ rarity }),
        },
        {
          id: 'metric',
          label: CATALOG_COPY.metric,
          value: query.metricKey,
          options: metricMenuOptions(metrics),
          searchable: true,
          searchPlaceholder: CATALOG_COPY.searchMetrics,
          onChange: (metricKey) =>
            onChange({
              metricKey,
              sortKey: metricKey || 'name',
              sortDirection: metricKey ? 'desc' : 'asc',
            }),
        },
      ]}
      overflowLabel={CATALOG_COPY.moreFilters}
      overflowSelects={[
        {
          id: 'subcategory',
          label: CATALOG_COPY.subcategory,
          value: query.subcategory,
          options: options.subcategory,
          searchable: true,
          searchPlaceholder: CATALOG_COPY.subcategory,
          onChange: (subcategory) => onChange({ subcategory }),
        },
        {
          id: 'character',
          label: CATALOG_COPY.usableCharacter,
          value: query.character,
          options: options.character,
          onChange: (character) => onChange({ character: character as CharacterFilter }),
        },
        {
          id: 'dlc',
          label: CATALOG_COPY.dlcFilter,
          value: query.dlc,
          options: options.dlc,
          onChange: (dlc) => onChange({ dlc: dlc as DlcFilter }),
        },
        {
          id: 'quest',
          label: CATALOG_COPY.questFilter,
          value: query.quest,
          options: options.quest,
          onChange: (quest) => onChange({ quest: quest as QuestFilter }),
        },
        {
          id: 'acquisition-status',
          label: CATALOG_COPY.acquisitionStatusFilter,
          value: query.acquisitionStatus,
          options: options.acquisitionStatus,
          onChange: (acquisitionStatus) =>
            onChange({ acquisitionStatus: acquisitionStatus as AcquisitionStatusFilter }),
        },
        {
          id: 'value',
          label: CATALOG_COPY.value,
          value: query.valueSource,
          options: options.value,
          onChange: (valueSource) =>
            onChange({ valueSource: valueSource as ItemQuery['valueSource'] }),
        },
        {
          id: 'sort',
          label: CATALOG_COPY.sort,
          value:
            COLUMN_SORT_KEYS.includes(query.sortKey as ColumnSortKey) ||
            metrics.some((metric) => metric.key === query.sortKey)
              ? query.sortKey
              : 'name',
          options: sortSelectOptions(metrics),
          searchable: true,
          searchPlaceholder: CATALOG_COPY.searchMetrics,
          onChange: (sortKey) => {
            const metric = metrics.some((entry) => entry.key === sortKey)
            onChange({
              sortKey,
              metricKey: metric ? sortKey : query.metricKey,
            })
          },
        },
        {
          id: 'direction',
          label: CATALOG_COPY.direction,
          value: query.sortDirection,
          disabled: query.bestInSlot,
          options: options.direction,
          onChange: (sortDirection) =>
            onChange({ sortDirection: sortDirection as ItemQuery['sortDirection'] }),
        },
      ]}
      toggles={[
        {
          id: 'best-in-slot',
          label: CATALOG_COPY.bestInSlot,
          checked: query.bestInSlot,
          onChange: (bestInSlot) =>
            onChange({
              bestInSlot,
              metricKey:
                bestInSlot && !query.metricKey
                  ? CATALOG_COPY.defaultBestInSlotMetric
                  : query.metricKey,
              sortKey: bestInSlot
                ? query.metricKey || CATALOG_COPY.defaultBestInSlotMetric
                : query.sortKey,
              sortDirection: bestInSlot ? 'desc' : query.sortDirection,
            }),
        },
        {
          id: 'group-by-slot',
          label: CATALOG_COPY.groupBySlot,
          checked: query.bestInSlot && query.groupBySlot,
          disabled: !query.bestInSlot,
          onChange: (groupBySlot) => onChange({ groupBySlot }),
        },
      ]}
    />
  )
}
