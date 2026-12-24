export interface VendorPriceQuote {
  value: number
  text: string
  label: string
}

export interface ScrapedPriceQuote {
  value: number
  text: string
  label: string
  currency: 'copper' | 'silver'
  kind: 'vendor' | 'buy' | 'sell' | 'listed'
}

export interface CraftingItemPrice {
  id: string
  name: string
  buyPrice: number | null
  sellPrice: number | null
  cannotSell: boolean
  silverBase: number | null
  silverMax: number | null
  vendorQuotes?: VendorPriceQuote[]
  scrapedQuotes?: ScrapedPriceQuote[]
  icon?: string | null
}

export interface CraftingRecipeSource {
  itemId: string
  title: string
  tokens: Array<string | number>
}

export interface CraftingAlternativeSource {
  itemId: string
  quantity: string | null
  groupName: string
  names: string[]
}

export interface CraftingCatalogInput {
  items: CraftingItemPrice[]
  recipes: CraftingRecipeSource[]
  alternatives: CraftingAlternativeSource[]
}
