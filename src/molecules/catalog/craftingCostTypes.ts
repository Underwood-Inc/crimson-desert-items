import type {
  ScrapedPriceQuote,
  VendorPriceQuote,
} from '../../atoms/craftingCatalog.ts'

export interface ParsedMaterial {
  kind: 'material'
  quantity: number
  quantityText: string
  name: string
}

export interface ParsedAlternativeGroup {
  kind: 'alternatives'
  quantity: number
  quantityText: string
  groupName: string
  names: string[]
}

export type ParsedIngredient = ParsedMaterial | ParsedAlternativeGroup

export interface ParsedRecipe {
  itemId: string
  title: string
  station: string | null
  ingredients: ParsedIngredient[]
  storedTokens: Array<string | number>
  parseComplete: boolean
  storedCopies: number
}

export type CostBasis = 'vendor' | 'buy' | 'craft' | 'unknown'

export interface MaterialCostLine {
  name: string
  quantity: number
  quantityText: string
  itemIds: string[]
  buyPriceText: number | null
  buyUnit: number | null
  vendorUnit: number | null
  vendorQuotes: VendorPriceQuote[]
  copperVendorUnit: number | null
  copperVendorQuotes: ScrapedPriceQuote[]
  listedQuotes: ScrapedPriceQuote[]
  sellPriceText: number | null
  sellUnit: number | null
  sellCopper: number | null
  silverBase: number | null
  silverMax: number | null
  craftUnit: number | null
  unitCost: number | null
  lineCost: number | null
  basis: CostBasis
  craftable: boolean
  note: string
  nested: CraftCostResult | null
}

export interface AlternativeCostLine {
  groupName: string
  quantity: number
  quantityText: string
  options: MaterialCostLine[]
  lineCost: number | null
  chosenName: string | null
  complete: boolean
  note: string
}

export interface CraftCostResult {
  itemId: string
  complete: boolean
  cost: number | null
  note: string
  materials: MaterialCostLine[]
  groups: AlternativeCostLine[]
}

export interface CraftProfitRow {
  itemId: string
  name: string
  icon: string | null
  recipes: ParsedRecipe[]
  sellPriceText: number | null
  sellValue: number | null
  sellCopper: number | null
  vendorUnit: number | null
  vendorQuotes: VendorPriceQuote[]
  copperVendorQuotes: ScrapedPriceQuote[]
  listedQuotes: ScrapedPriceQuote[]
  scrapedQuotes: ScrapedPriceQuote[]
  cannotSell: boolean
  silverBase: number | null
  silverMax: number | null
  craftCost: number | null
  craftCostCopper: number | null
  profit: number | null
  profitCopper: number | null
  complete: boolean
  status: string
  detail: CraftCostResult | null
  recipeDetails: CraftCostResult[]
}

