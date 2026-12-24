import fs from 'node:fs'
import path from 'node:path'

const srcPath = path.join(process.cwd(), 'src/molecules/catalog/soldByCollectRows.full.ts')
const dir = path.join(process.cwd(), 'src/molecules/catalog')
const lines = fs.readFileSync(srcPath, 'utf8').split('\n')
const slice = (a, b) => lines.slice(a - 1, b).join('\n')
const exportFns = (body) => body.replace(/^function /gm, 'export function ')

function write(name, content) {
  fs.writeFileSync(path.join(dir, name), content)
  return { name, lines: content.split('\n').length }
}

const report = []

report.push(
  write(
    'soldByCollectTypes.ts',
    `export interface LabeledVendorPrice {
  label: string
  copper: number
}

export interface SoldByVendorRow {
  seller: string
  shop: string
  prices: LabeledVendorPrice[]
  requirement?: string
}
`,
  ),
)

report.push(
  write(
    'soldByCollectParse.ts',
    `import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import {
  expandShopLabel,
  normalizeVendorShop,
  isQuestRequirementProse,
  isOwnerShorthandToken,
  isNamedFarmOrApiaryOwner,
  isRegionShortGeneralToken,
  SOLD_BY_CONTEXT_TAGS,
  isBrokenStreetVendorParseRow,
  isGluedPriceVendorRow,
  isFragmentaryVendorShopRow,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import { isBarePriceToken } from './soldByVendorPriceCore.ts'

${exportFns(slice(36, 96))}

${exportFns(slice(166, 175))}

${exportFns(slice(626, 636))}

${exportFns(slice(982, 999))}
`,
  ),
)

report.push(
  write(
    'soldByVendorQuoteParse.ts',
    `import { isNamedFarmOrApiaryOwner, normalizeVendorShop } from './vendorPresentation.ts'

${exportFns(slice(188, 211))}
`,
  ),
)

report.push(
  write(
    'soldByVendorPriceCore.ts',
    `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'
import { normalizeVendorShop, vendorShopNamesMatch } from './vendorPresentation.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectTypes.ts'
import { parseShopQuoteLabel } from './soldByVendorQuoteParse.ts'

${exportFns(slice(97, 165))}

${exportFns(slice(396, 420))}

${slice(421, 437)}

${exportFns(slice(476, 481))}
`,
  ),
)

report.push(
  write(
    'soldByVendorShop.ts',
    `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, soldByCatalogTokenToCopper } from './storedPriceTokens.ts'
import {
  expandShopLabel,
  sanitizeShopDisplayName,
  normalizeVendorShop,
  vendorShopNamesMatch,
  isCatalogShopRoleSeller,
  isGenericVendorRoleSeller,
  isRegionShortGeneralToken,
  looksLikeSellerToken,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { expandShopWithAliases } from './vendorShopAliasIndex.ts'
import { storeSellerLabel } from './internalCodeLabel.ts'
import { isBarePriceToken, scrapedShopMatchesLabel, scrapedVendorQuoteForShop } from './soldByVendorPriceCore.ts'
import { smugglerNormKey } from './soldByVendorQuoteParse.ts'

${exportFns(slice(212, 375))}

${exportFns(slice(438, 455))}

${exportFns(slice(456, 462))}

${exportFns(slice(463, 475))}

${exportFns(slice(482, 498))}

${exportFns(slice(637, 799))}
`,
  ),
)

report.push(
  write(
    'soldByCollectRequirements.ts',
    `import {
  normalizeVendorShop,
  vendorShopNamesMatch,
  parseSellerShopAfterRequirementLine,
  expandShopLabel,
  type VendorListingRow,
} from './vendorPresentation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import { canonicalProvisionerShop } from './soldByVendorShop.ts'

${exportFns(slice(499, 625))}
`,
  ),
)

report.push(
  write(
    'soldByVendorRowMerge.ts',
    `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { toCopper } from './currency.ts'
import { normalizeVendorShop, expandShopLabel, isNamedFarmOrApiaryOwner, type VendorListingRow } from './vendorPresentation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import {
  pushUniquePrice,
  preferredVendorBuyPrices,
  storedPriceIsSellLeak,
  vendorPriceLabel,
  scrapedShopMatchesLabel,
} from './soldByVendorPriceCore.ts'
import { parseShopQuoteLabel } from './soldByVendorQuoteParse.ts'
import {
  canonicalProvisionerShop,
  resolveScrapedVendorRow,
  storedShopTokenForSeller,
  sanitizeVendorSeller,
} from './soldByVendorShop.ts'
import { sellerForStreetVendorFromTokens } from './soldByCollectParse.ts'

${exportFns(slice(376, 395))}

${exportFns(slice(845, 874))}

${exportFns(slice(800, 844))}

${exportFns(slice(875, 981))}
`,
  ),
)

const collectImports = `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { bareStoredPriceToCopper, soldByCatalogTokenToCopper } from './storedPriceTokens.ts'
import { toCopper } from './currency.ts'
import {
  expandShopLabel,
  normalizeVendorShop,
  pairVendorTokens,
  parseMashedSoldByToken,
  parseMashedDuplicateSoldByToken,
  parseDuplicateSellerSoldByLine,
  parseSellerShopAfterRequirementLine,
  parseSpacedSoldByLine,
  isBrokenStreetVendorParseRow,
  isGluedPriceVendorRow,
  isFragmentaryVendorShopRow,
  isMashedSoldBySpacedLine,
  isQuestRequirementProse,
  parseGluedSellerShopRequirementLine,
  isCatalogShopRoleSeller,
  isNamedFarmOrApiaryOwner,
  isOwnerShorthandToken,
  type VendorListingRow,
} from './vendorPresentation.ts'
import { sellerForReadableShop } from './sellerReadableShopIndex.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import {
  expandStoredSeparators,
  pricedRowsFromDuplicateTokens,
  sellerForStreetVendorFromTokens,
  filterVendorListingRows,
  isSkippableProseLine,
} from './soldByCollectParse.ts'
import {
  vendorPriceLabel,
  pushUniquePrice,
  collapseDuplicateBuyPrices,
  sortPrices,
  scrapedVendorQuoteForShop,
  storedPriceIsSellLeak,
  preferredVendorBuyPrices,
  scrapedShopMatchesLabel,
} from './soldByVendorPriceCore.ts'
import { parseShopQuoteLabel } from './soldByVendorQuoteParse.ts'
import {
  canonicalProvisionerShop,
  rowMergeKey,
  sellerForShop,
  catalogShopRoleSellerForShop,
  skipCatalogShopRoleSellerForScrapedRow,
  sanitizeVendorSeller,
  sanitizeVendorShopLabel,
  normalizeSellerShop,
  ronnieGreymaneCookShop,
  buildSellerReadableProvisionerShop,
  storedShopTokenForSeller,
  resolveScrapedVendorRow,
  isShortGeneralShop,
} from './soldByVendorShop.ts'
import {
  applyStoredRequirementsToVendors,
  attachRequirementsFromCatalogLines,
  sanitizeVendorRowRequirement,
} from './soldByCollectRequirements.ts'
import {
  dropRedundantPricelessSellerRows,
  collapseVendorRowsBySellerShop,
  ensureAllScrapedVendorQuotes,
} from './soldByVendorRowMerge.ts'
`

const buildBody = lines.slice(1008, 1395).join('\n')
const refineBody = lines.slice(1396, 1795).join('\n')
const part2Body = lines.slice(1795, 2143).join('\n')

const continuationReturn = `  return {
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
    separated,
    lines,
    pairedStored,
    fullPaired,
    storedPairs,
    trustByOwner,
    proseLines,
    orphanPriceCoppers,
    sellCopper,
    vendorQuotes,
    readableBySeller,
    fullCatalogLines,
    catalogLinePool,
    globalAfterRequirement,
    globalOnceYouKnow,
    globalVendorWindow,
    requirementBySeller,
    attachedRequirements,
    byShop,
    vendors,
    upsertVendorRow,
    mergeDuplicateShops,
    attachSellerForShop,
    attachSellersFromStoredCatalog,
    learnGate,
  }
`

report.push(
  write(
    'soldByCollectMidState.ts',
    `import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'

export type SoldByCollectMidState = Omit<
  SoldByCollectContinuation,
  'mergeDuplicateShops' | 'attachSellerForShop' | 'attachSellersFromStoredCatalog' | 'learnGate'
> & { learnGate?: string }
`,
  ),
)

report.push(
  write(
    'soldByCollectPhasesBuild.ts',
    `${collectImports}
import type { SoldByCollectMidState } from './soldByCollectMidState.ts'

export function collectSoldByRowsPhaseBuild(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[],
  sellerReadableShops: ReadonlyMap<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  vendorFullLines: string[],
): SoldByCollectMidState {
${buildBody}
  return {
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
    separated,
    lines,
    pairedStored,
    fullPaired,
    storedPairs,
    trustByOwner,
    proseLines,
    orphanPriceCoppers,
    sellCopper,
    vendorQuotes,
    readableBySeller,
    fullCatalogLines,
    catalogLinePool,
    globalAfterRequirement,
    globalOnceYouKnow,
    globalVendorWindow,
    requirementBySeller,
    attachedRequirements,
    byShop,
    vendors: [...byShop.values()],
    upsertVendorRow,
  }
}
`,
  ),
)

report.push(
  write(
    'soldByCollectPhasesRefine.ts',
    `${collectImports}
import type { SoldByCollectMidState } from './soldByCollectMidState.ts'
import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'

export function collectSoldByRowsPhaseRefine(mid: SoldByCollectMidState): SoldByCollectContinuation {
  let {
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
    separated,
    lines,
    pairedStored,
    fullPaired,
    storedPairs,
    trustByOwner,
    proseLines,
    orphanPriceCoppers,
    sellCopper,
    vendorQuotes,
    readableBySeller,
    fullCatalogLines,
    catalogLinePool,
    globalAfterRequirement,
    globalOnceYouKnow,
    globalVendorWindow,
    requirementBySeller,
    attachedRequirements,
    byShop,
    upsertVendorRow,
  } = mid
  let vendors = [...byShop.values()]
${refineBody.replace(/^\s*let vendors = \[\.\.\.byShop\.values\(\)\]\n/, '')}
${continuationReturn}
}
`,
  ),
)

report.push(
  write(
    'soldByCollectPhases.ts',
    `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'
import { collectSoldByRowsPhaseBuild } from './soldByCollectPhasesBuild.ts'
import { collectSoldByRowsPhaseRefine } from './soldByCollectPhasesRefine.ts'

export function collectSoldByRowsPhaseOne(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[],
  sellerReadableShops: ReadonlyMap<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
  vendorFullLines: string[],
): SoldByCollectContinuation {
  const mid = collectSoldByRowsPhaseBuild(
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
  )
  return collectSoldByRowsPhaseRefine(mid)
}
`,
  ),
)

report.push(
  write(
    'soldByCollectPhasesFinalize.ts',
    `${collectImports}
import type { SoldByCollectContinuation } from './soldByCollectContinuation.ts'

export function collectSoldByRowsPhaseTwo(
  ctx: SoldByCollectContinuation,
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const {
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
    separated,
    lines,
    pairedStored,
    fullPaired,
    storedPairs,
    trustByOwner,
    proseLines,
    sellCopper,
    vendorQuotes,
    readableBySeller,
    fullCatalogLines,
    catalogLinePool,
    globalAfterRequirement,
    globalOnceYouKnow,
    globalVendorWindow,
    requirementBySeller,
    attachedRequirements,
    byShop,
    upsertVendorRow,
    mergeDuplicateShops,
    attachSellerForShop,
    attachSellersFromStoredCatalog,
    learnGate,
  } = ctx
  let { vendors } = ctx
${part2Body}
}
`,
  ),
)

report.push(
  write(
    'soldByCollectContinuation.ts',
    `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { VendorListingRow } from './vendorPresentation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'

export type SoldByCollectContinuation = {
  tokens: string[]
  scrapedQuotes: ScrapedPriceQuote[]
  knownSellCopper: number | null
  extraLines: string[]
  sellerReadableShops: ReadonlyMap<string, string>
  vendorShopAliases: ReadonlyMap<string, string>
  vendorFullLines: string[]
  separated: string[]
  lines: string[]
  pairedStored: VendorListingRow[]
  fullPaired: VendorListingRow[]
  storedPairs: VendorListingRow[]
  trustByOwner: Map<string, string>
  proseLines: string[]
  orphanPriceCoppers: number[]
  sellCopper: number | null
  vendorQuotes: ScrapedPriceQuote[]
  readableBySeller: Map<string, string>
  fullCatalogLines: string[]
  catalogLinePool: string[]
  globalAfterRequirement?: string
  globalOnceYouKnow?: string
  globalVendorWindow?: string | null
  requirementBySeller: Map<string, string>
  attachedRequirements: Set<string>
  byShop: Map<string, SoldByVendorRow>
  vendors: SoldByVendorRow[]
  upsertVendorRow: (seller: string, shop: string, copper: number, requirement?: string) => void
  mergeDuplicateShops: () => void
  attachSellerForShop: (row: SoldByVendorRow) => void
  attachSellersFromStoredCatalog: () => void
  learnGate?: string
}
`,
  ),
)

report.push(
  write(
    'soldByCollectRows.ts',
    `import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectTypes.ts'
import { collectSoldByRowsPhaseOne } from './soldByCollectPhases.ts'
import { collectSoldByRowsPhaseTwo } from './soldByCollectPhasesFinalize.ts'

export type { LabeledVendorPrice, SoldByVendorRow } from './soldByCollectTypes.ts'
export { vendorPriceLabel } from './soldByVendorPriceCore.ts'

export function collectSoldByRows(
  tokens: string[],
  scrapedQuotes: ScrapedPriceQuote[],
  knownSellCopper: number | null,
  extraLines: string[] = [],
  sellerReadableShops: ReadonlyMap<string, string> = new Map(),
  vendorShopAliases: ReadonlyMap<string, string> = new Map(),
  vendorFullLines: string[] = [],
): { proseLines: string[]; sellCopper: number | null; vendors: SoldByVendorRow[] } {
  const ctx = collectSoldByRowsPhaseOne(
    tokens,
    scrapedQuotes,
    knownSellCopper,
    extraLines,
    sellerReadableShops,
    vendorShopAliases,
    vendorFullLines,
  )
  return collectSoldByRowsPhaseTwo(ctx)
}
`,
  ),
)

// cleanup obsolete files
for (const obsolete of [
  'soldByCollectPhaseSetup.ts',
  'soldByCollectPhaseVendors.ts',
  'soldByCollectPhaseEnrich.ts',
  'soldByCollectPhaseFinalize.ts',
  'soldByCollectState.ts',
]) {
  const p = path.join(dir, obsolete)
  if (fs.existsSync(p)) fs.unlinkSync(p)
}

console.log(JSON.stringify(report, null, 2))