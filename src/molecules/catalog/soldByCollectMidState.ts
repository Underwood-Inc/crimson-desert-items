import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'

export type SoldByCollectMidState = Omit<
  SoldByCollectContinuation,
  'mergeDuplicateShops' | 'attachSellerForShop' | 'attachSellersFromStoredCatalog' | 'learnGate'
> & { learnGate?: string }
