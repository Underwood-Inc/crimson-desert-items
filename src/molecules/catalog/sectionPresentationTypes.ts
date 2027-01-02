import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { RecoverableItemContext } from './recoverablePricing.ts'
import type { RecipeIngredientRow } from './recipeIngredientRows.ts'
import type { DispatchOperationView } from './dispatchOperationsPresentation.ts'

export interface SectionPresentContext {
  recoverable?: RecoverableItemContext
  scrapedQuotes?: ScrapedPriceQuote[]
  knownSellCopper?: number | null
  sellerReadableShops?: ReadonlyMap<string, string>
  vendorShopAliases?: ReadonlyMap<string, string>
  /** Rich vendor rows from item_vendors_full (requirements + prices). */
  vendorFullLines?: string[]
}

export interface SectionChip {
  label: string
  value: string
  stored: string
  /** When set to price, UI may render the value with coin glyphs. */
  valueKind?: 'price' | 'text'
  valueCopper?: number
}

export type SectionEntry =
  | { kind: 'chip'; chip: SectionChip }
  | { kind: 'line'; text: string }
  | {
      kind: 'vendor'
      seller: string
      shop: string
      priceCopper?: number | null
      priceLabel?: string
      requirement?: string
      prices?: Array<{ label: string; copper: number }>
    }
  | { kind: 'craftRecipe'; ingredients: RecipeIngredientRow[] }
  | { kind: 'compactRow'; segments: string[] }
  | {
      kind: 'npcTrustList'
      intro: string
      rows: Array<{ npc: string; location: string; chanceLabel: string | null }>
    }
  | {
      kind: 'entryTable'
      columns: Array<{ id: string; label: string; align?: 'left' | 'right' }>
      rows: string[][]
    }
  | {
      kind: 'dispatchOperationList'
      intro: string
      operations: DispatchOperationView[]
      declaredOperationCount?: number | null
    }
  | {
      kind: 'foodTrustList'
      rows: Array<{ name: string; points: number | null; pointsLabel: string }>
    }

export interface SectionPresentation {
  chips: SectionChip[]
  storedLines: string[]
  unsplittable: string[]
  entries: SectionEntry[]
}