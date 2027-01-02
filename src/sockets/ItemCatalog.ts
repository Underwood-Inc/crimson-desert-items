import type { CatalogFacetSnapshot } from '../atoms/catalogFacets.ts'
import type { CatalogMeta, ListItem } from '../atoms/catalogList.ts'
import type { ItemQuery } from '../atoms/catalogQuery.ts'
import type { ItemRecord } from '../atoms/itemRecord.ts'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import type { CraftingCatalogInput, ScrapedPriceQuote } from '../atoms/craftingCatalog.ts'
import type { FuzzyTermAssist, NameWordFuzzyIndex } from '../molecules/search/nameWordFuzzy.ts'

export interface MetricScale {
  max: number | null
  rule: 'max_refined' | 'max_present' | 'unscalable'
}

export interface PetMountAcquisitionStats {
  rows: number
  specificSource: number
  genericTamingOnly: number
  unknown: number
  petsSpecific: number
  mountsSpecific: number
  petsGeneric: number
  mountsGeneric: number
  mountsUnknown: number
}

export interface ItemCatalog {
  getMeta(): CatalogMeta
  iconForName(name: string): string | null
  itemIdForMaterialName(name: string): string | null
  listCategories(): string[]
  listCategoryIcons(): Record<string, string | null>
  listSlotIcons(): Record<string, string | null>
  listItemTypeIcons(): Record<string, string | null>
  getPetMountAcquisitionStats(): PetMountAcquisitionStats
  listRarities(): string[]
  listTiers(): string[]
  listCharacters(): string[]
  listUsableOnEquipment(): string[]
  listSubcategories(category: string): string[]
  listMetricScales(): Record<string, MetricScale>
  listCategoryMetricScales(): Record<string, Record<string, MetricScale>>
  listCategoryMetricCounts(): Record<string, Record<string, number>>
  listCraftingCatalog(): CraftingCatalogInput
  listMetrics(): MetricDefinition[]
  queryList(query: ItemQuery, options?: { searchText?: string }): ListItem[]
  queryFacetSnapshot(query: ItemQuery, searchText?: string): CatalogFacetSnapshot
  getItemDetail(itemId: string): ItemRecord | null
  getScrapedPriceQuotes(itemId: string): ScrapedPriceQuote[]
  getSellerReadableShops(): ReadonlyMap<string, string>
  getVendorShopAliases(): ReadonlyMap<string, string>
  getFuzzySearchAssist(): FuzzyTermAssist
  getNameWordFuzzyIndex(): NameWordFuzzyIndex
}
