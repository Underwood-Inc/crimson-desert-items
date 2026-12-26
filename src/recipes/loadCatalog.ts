import type { CatalogMeta } from '../atoms/catalogList.ts'
import type { MetricDefinition } from '../atoms/metricDefinition.ts'
import type { ItemCatalog, MetricScale } from '../sockets/ItemCatalog.ts'

export interface CatalogBootstrap {
  catalog: ItemCatalog
  meta: CatalogMeta
  metrics: MetricDefinition[]
  categories: string[]
  allSubcategories: string[]
  rarities: string[]
  tiers: string[]
  characters: string[]
  usableOnEquipment: string[]
  categoryImages: Record<string, string | null>
  slotImages: Record<string, string | null>
  itemTypeImages: Record<string, string | null>
  metricScales: Record<string, MetricScale>
  categoryMetricCounts: Record<string, Record<string, number>>
}

export function loadCatalog(catalog: ItemCatalog): CatalogBootstrap {
  return {
    catalog,
    meta: catalog.getMeta(),
    metrics: catalog.listMetrics(),
    categories: catalog.listCategories(),
    allSubcategories: catalog.listSubcategories('all'),
    rarities: catalog.listRarities(),
    tiers: catalog.listTiers(),
    characters: catalog.listCharacters(),
    usableOnEquipment: catalog.listUsableOnEquipment(),
    categoryImages: catalog.listCategoryIcons(),
    slotImages: catalog.listSlotIcons(),
    itemTypeImages: catalog.listItemTypeIcons(),
    metricScales: catalog.listMetricScales(),
    categoryMetricCounts: catalog.listCategoryMetricCounts(),
  }
}
