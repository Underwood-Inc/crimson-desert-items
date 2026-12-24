import { CATALOG_COPY } from './catalogCopy.ts'

/**
 * Documents what was searched when there is no `silver` currency item parallel to `copper`.
 * Does not treat silver ore, pouches, or gear as the silver coin denomination.
 */
export function silverCurrencySearchDisclosure(): string {
  return CATALOG_COPY.silverCurrencySearchDisclosure
}