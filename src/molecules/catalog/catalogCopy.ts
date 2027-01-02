import { ABYSS_USABLE_ON_TYPES } from '../../atoms/abyssUsableOn.ts'
import { categoryLabel, metricGroupLabel } from './categoryLabels.ts'
import { acquisitionStatusLabel } from './internalCodeLabel.ts'
import { formatIntegerForDisplay } from './presentationCopy.ts'
import type { ColumnSortKey } from '../../atoms/catalogQuery.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { COLUMN_SORT_KEYS, RARITY_ORDER } from '../../atoms/catalogQuery.ts'

export const CATALOG_COPY = {
  title: 'Crimson Desert Items',
  subtitle: 'Browse, filter, and rank the full item database.',
  installApp: 'Install app',
  opening: 'Opening SQLite database…',
  openFailed: 'Failed to open the SQLite database.',
  hoverHint: 'Hover for a quick preview. Click an item for the full details page. Hold Alt to freeze the tooltip, then use Pin.',
  openFullDetails: 'Details',
  backToCatalog: 'Back to catalog',
  itemDetailsPage: 'Item details',
  pinItem: 'Pin floating card',
  rowPinHint: 'Pin',
  loadingDetail: 'Loading item details…',
  pinTooltip: 'Pin tooltip',
  unpinTooltip: 'Unpin tooltip',
  dragTooltip: 'Drag',
  compareTooltip: 'Compare',
  exitCompare: 'Exit compare',
  compareTitle: 'Pinned comparison',
  compareEmpty: 'No shared metrics to compare.',
  compareCards: 'Full cards',
  compareDiff: 'Differences only',
  closeCompare: 'Close comparison',
  radarTitle: 'Metric radar',
  radarEmpty: 'Need at least three shared metrics with a stored maximum to draw the radar.',
  radarOmitted: 'Left off the radar because no positive maximum is stored:',
  radarScale: 'Each axis runs from 0 to that metric’s highest stored value in the database:',
  pinLimit: 'Three items are already pinned. Unpin one before pinning another.',
  moreFilters: 'More filters',
  searchAndFilters: 'Search & filters',
  craftingSearchPanel: 'Search recipes',
  craftingSearchPlaceholder: 'Search craftable recipes…',
  craftingSearchMatches: (count: number, query: string) =>
    `${formatIntegerForDisplay(count)} recipe${count === 1 ? '' : 's'} match “${query}”`,
  craftingPaneRecipes: 'Recipe list',
  craftingPaneDetails: 'Recipe details',
  closeSidePanel: 'Close',
  searchLabel: 'Search',
  searchPlaceholder: 'Search items...',
  searchSyntax: '"exact phrase"   iron ore   axe | sword   bek*   @fish   @materials',
  searchHint:
    'Use quotes for exact phrases, space for AND, | for OR, trailing * for prefix, and @ for categories (e.g. @weapons, @mounts), subcategories, @fish, @food, @potions, @recipes, metrics, rarity, tier, or character.',
  recentSearches: 'Recent searches',
  clearRecentSearches: 'Clear',
  removeRecentSearch: 'Remove recent search',
  searchFilters: 'Search filters',
  emptyResults: 'No items match the current filters.',
  emptyHeading: 'No matching items',
  emptySearchExplanation: 'Nothing in the catalog matches this search with the current filters.',
  emptyFilterExplanation: 'Nothing in the catalog matches the current filters.',
  clearFilters: 'Clear filters and search',
  groupNav: 'Catalog groups',
  allCategories: 'All categories',
  categories: 'Categories',
  slots: 'Slots',
  itemTypes: 'Item types',
  noRarityData: 'No rarity data',
  unrated: 'Unrated',
  metricColumns: 'Metric columns',
  noMetric: 'No metric',
  chooseMetric: 'Choose a metric',
  searchMetrics: 'Search metrics...',
  selectNoMatches: 'No matches',
  metric: 'Metric',
  category: 'Category',
  subcategory: 'Subcategory',
  rarity: 'Rarity',
  usableCharacter: 'Usable character',
  dlcFilter: 'DLC',
  questFilter: 'Quest reward',
  acquisitionStatusFilter: 'Acquisition status',
  acquisitionStatus: 'Acquisition status',
  locationText: 'Location',
  acquisitionText: 'Acquisition text',
  tamingMethod: 'Taming method',
  allAcquisitionStatuses: 'All statuses',
  value: 'Value',
  sort: 'Sort',
  direction: 'Direction',
  bestInSlot: 'Best in slot',
  groupBySlot: 'Group by slot',
  anyCharacter: 'Any',
  emptyValue: '—',
  noIcon: 'No icon',
  noCategoryImage: 'No image',
  usableBy: 'Usable by',
  usableOnEquipment: 'Usable on',
  allUsableOnEquipment: 'All equipment',
  usableOnUnknown: 'Restriction not stated',
  noCharacterRestriction: 'No character restriction',
  dlc: 'DLC',
  quest: 'Quest',
  questReward: 'Quest reward',
  description: 'Description',
  restoredDetails: 'Details',
  cannotSell: 'Cannot sell',
  destroyedOnBreak: 'Destroyed on break',
  dlcChip: 'DLC',
  newInDlc: 'New in DLC',
  buyPrice: 'Buy price',
  sellPrice: 'Sell price',
  sourceLabel: 'Source',
  variantOf: 'Variant of',
  walkthrough: 'Walkthrough',
  mapPoints: 'Map points',
  vendors: 'Vendors',
  questRewards: 'Quest rewards',
  craftingAlternatives: 'Crafting alternatives',
  refinementAlternatives: 'Refinement alternatives',
  effects: 'Effects',
  abyssGear: 'Abyss Gear',
  sockets: 'sockets',
  preSlotted: 'Pre-slotted',
  refinement: 'Refinement',
  stats: 'Stats',
  or: 'OR',
  reachedFrom: 'reached from',
  duplicateGearPath: 'duplicate-gear path exists',
  refinementMaterialsPath: 'Materials path',
  refinementDuplicateGearPath: 'Duplicate gear path',
  refinementAlternativePath: 'Alternative materials path',
  refinementAlternativePaths: 'Other ways to reach this level',
  refinementStepLabel: (fromLabel: string, toLabel: string) => `${fromLabel} → ${toLabel}`,
  refinementFusionNote: 'Some levels can be reached through Fusion at a blacksmith instead of the paths below.',
  abyssArtifactFirst: 'Abyss Artifact first needed',
  acquisition: 'Acquisition',
  npcTrustRewardTitle: 'NPC Trust Reward',
  npcTrustRewardIntro:
    'These NPCs can give this item once their trust is maxed. When a percentage is shown, that is the chance to receive this item on the trust reward roll; without a percentage, the reward is guaranteed.',
  npcTrustColumnNpc: 'NPC',
  npcTrustColumnLocation: 'Location',
  npcTrustColumnChance: 'Reward chance',
  npcTrustChanceLabel: (percent: string) => `${percent} chance`,
  npcTrustExpandAll: (total: number) => `Show all ${formatIntegerForDisplay(total)} NPCs`,
  npcTrustShowFewer: 'Show fewer NPCs',
  foodTrustColumnItem: 'Item',
  foodTrustColumnPoints: 'Trust Points',
  foodTrustFavoriteLabel: 'Favorite food',
  foodTrustSearchPlaceholder: 'Search food items',
  dropSourceColumnSource: 'Source',
  dropSourceColumnDetails: 'Drop details',
  dropSourceExpandAll: (total: number) => `Show all ${formatIntegerForDisplay(total)} sources`,
  dropSourceShowFewer: 'Show fewer sources',
  dispatchOperationsIntro:
    'Camp dispatch operations that can reward this item. Send mercenaries from a camp you control.',
  dispatchChanceLabel: (percent: string) => `${percent} chance`,
  dispatchExpandAll: (total: number) => `Show all ${formatIntegerForDisplay(total)} operations`,
  dispatchShowFewer: 'Show fewer operations',
  materialAcquisitionUnknown: 'No acquisition sources are stored for this material.',
  copperCoin: 'Copper coin',
  silverCoin: 'Silver coin',
  currencyDetails: 'Currency details',
  currencyRawCopper: 'Copper',
  currencyConversion: 'Currency conversion',
  currencyConversionRule: '100 copper = 1 silver',
  metrics: 'Metrics',
  base: 'Base',
  max: 'Max',
  level: 'Level',
  materials: 'Materials',
  price: 'Price',
  itemsWord: 'items',
  itemWord: 'item',
  metricsWord: 'metrics',
  defaultBestInSlotMetric: 'attack',
  noMetricsForCategory: 'No metrics for this category',
  bestInSlotSuspendedNoMetrics:
    'Best in slot is on, but this category has no sortable metrics in the database. Showing all matching items without metric ranking.',
  detailTriggerSelector: '[data-detail-trigger]',
} as const

export const COLUMN_LABELS: Record<ColumnSortKey, string> = {
  name: 'Name',
  category: 'Category',
  slot: 'Slot',
  itemType: 'Item type',
  rarity: 'Rarity',
  usableBy: 'Usable by',
  usableOn: 'Usable on',
  flags: 'Flags',
  acquisitionStatus: 'Acquisition status',
  locationText: 'Location',
  acquisitionText: 'Acquisition text',
  tamingMethod: 'Taming method',
}

export function catalogStats(itemCount: number, metricCount: number): string {
  return `${formatIntegerForDisplay(itemCount)} ${CATALOG_COPY.itemsWord} · ${metricCount} ${CATALOG_COPY.metricsWord}`
}

export function showingCount(visible: number, total: number, extra = ''): string {
  return `Showing ${formatIntegerForDisplay(visible)} of ${formatIntegerForDisplay(total)}${extra}`
}

export function emptyResultsExplanation(search: string): string {
  return search.trim() ? CATALOG_COPY.emptySearchExplanation : CATALOG_COPY.emptyFilterExplanation
}

export function bestInSlotSuffix(metricLabel: string, valueSource: 'base' | 'max'): string {
  return ` · Best in slot by ${metricLabel} (${valueSource === 'max' ? 'max refined' : 'base'})`
}

export function itemCountLabel(count: number): string {
  return `${formatIntegerForDisplay(count)} ${count === 1 ? CATALOG_COPY.itemWord : CATALOG_COPY.itemsWord}`
}

export function groupCountText(count: number): string {
  return itemCountLabel(count)
}

export function rarityBreakdownText(
  rarities: Array<{ rarity: string; count: number }>,
  unrated: number,
): string {
  const parts = rarities.map((entry) => `${entry.rarity} ${formatIntegerForDisplay(entry.count)}`)
  if (unrated > 0) {
    parts.push(`${CATALOG_COPY.unrated} ${formatIntegerForDisplay(unrated)}`)
  }
  return parts.length > 0 ? parts.join(' · ') : CATALOG_COPY.noRarityData
}

export function filterSelects(input: {
  categories: string[]
  subcategories: string[]
  categoryImages?: Record<string, string | null>
  categoryImageUrl?: (icon: string | null) => string | null
}) {
  return {
    category: [
      { value: 'all', label: CATALOG_COPY.allCategories },
      ...input.categories.map((category) => {
        const icon = input.categoryImages?.[category] ?? null
        return {
          value: category,
          label: categoryLabel(category),
          imageUrl: input.categoryImageUrl ? input.categoryImageUrl(icon) : null,
          missingImageText: icon ? undefined : CATALOG_COPY.noCategoryImage,
        }
      }),
    ],
    subcategory: [
      { value: 'all', label: 'All subcategories' },
      ...input.subcategories.map((subcategory) => ({
        value: subcategory,
        label: subcategory,
      })),
    ],
    rarity: [
      { value: 'all', label: 'All rarities' },
      ...RARITY_ORDER.map((rarity) => ({ value: rarity, label: rarity })),
      { value: 'unrated', label: CATALOG_COPY.unrated },
    ],
    character: [
      { value: 'all', label: 'All characters' },
      { value: 'Kliff', label: 'Kliff' },
      { value: 'Damiane', label: 'Damiane' },
      { value: 'Oongka', label: 'Oongka' },
      { value: 'unrestricted', label: 'Unrestricted' },
    ],
    dlc: [
      { value: 'all', label: 'All items' },
      { value: 'dlc', label: 'DLC only' },
      { value: 'base', label: 'Base game' },
    ],
    quest: [
      { value: 'all', label: 'All items' },
      { value: 'quest', label: 'Quest rewards' },
      { value: 'other', label: 'Not quest rewards' },
    ],
    acquisitionStatus: [
      { value: 'all', label: CATALOG_COPY.allAcquisitionStatuses },
      { value: 'specific_source', label: acquisitionStatusLabel('specific_source') },
      { value: 'generic_taming_only', label: acquisitionStatusLabel('generic_taming_only') },
      { value: 'unknown', label: acquisitionStatusLabel('unknown') },
    ],
    usableOn: [
      { value: 'all', label: CATALOG_COPY.allUsableOnEquipment },
      ...ABYSS_USABLE_ON_TYPES.map((equipment) => ({ value: equipment, label: equipment })),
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

export function metricMenuOptions(metrics: MetricDefinition[]) {
  return [
    { value: '', label: CATALOG_COPY.noMetric },
    ...metrics.map((metric) => ({
      value: metric.key,
      label: metric.label,
      group: metricGroupLabel(metric.group),
    })),
  ]
}

export function sortSelectOptions(metrics: MetricDefinition[]) {
  return [
    ...COLUMN_SORT_KEYS.map((key) => ({ value: key, label: COLUMN_LABELS[key] })),
    ...metrics.map((metric) => ({ value: metric.key, label: metric.label })),
  ]
}

export function formatAbyssUsableOnDisplay(usableOn: string[] | null): string {
  if (usableOn && usableOn.length > 0) return usableOn.join(', ')
  return CATALOG_COPY.emptyValue
}

export function abyssUsableOnMetaLine(usableOn: string[] | null): string | null {
  if (!usableOn || usableOn.length === 0) return null
  return `${CATALOG_COPY.usableOnEquipment}: ${usableOn.join(', ')}`
}

export function tableColumns(
  metricKey: string,
  metricLabel: string | undefined,
  includeAcquisition = false,
  includeUsableOn = false,
) {
  if (includeAcquisition) {
    return [
      { key: 'name', label: COLUMN_LABELS.name },
      { key: 'acquisitionStatus', label: COLUMN_LABELS.acquisitionStatus },
      { key: 'locationText', label: COLUMN_LABELS.locationText },
      { key: 'acquisitionText', label: COLUMN_LABELS.acquisitionText },
      { key: 'tamingMethod', label: COLUMN_LABELS.tamingMethod },
    ]
  }
  if (includeUsableOn) {
    return [
      { key: 'name', label: COLUMN_LABELS.name },
      { key: 'usableOn', label: COLUMN_LABELS.usableOn },
      { key: 'rarity', label: COLUMN_LABELS.rarity, optional: true },
      { key: metricKey, label: metricLabel ?? CATALOG_COPY.metric },
      { key: 'flags', label: COLUMN_LABELS.flags, optional: true },
    ]
  }
  return [
    { key: 'name', label: COLUMN_LABELS.name },
    { key: 'category', label: COLUMN_LABELS.category, optional: true },
    { key: 'slot', label: COLUMN_LABELS.slot },
    { key: 'itemType', label: COLUMN_LABELS.itemType, optional: true },
    { key: 'rarity', label: COLUMN_LABELS.rarity, optional: true },
    { key: 'usableBy', label: COLUMN_LABELS.usableBy, optional: true },
    { key: metricKey, label: metricLabel ?? CATALOG_COPY.metric },
    { key: 'flags', label: COLUMN_LABELS.flags, optional: true },
  ]
}
