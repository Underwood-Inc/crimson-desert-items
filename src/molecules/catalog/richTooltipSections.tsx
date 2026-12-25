import type { ReactNode } from 'react'
import type { DetailSection } from '../../views/components/DetailCard.tsx'
import detailStyles from '../../views/components/DetailCard.module.scss'
import { cls } from '../../views/cls.ts'
import { StatsBlock } from '../../views/components/StatsBlock.tsx'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import { CATALOG_COPY } from './catalogCopy.ts'
import { acquisitionLines } from './acquisitionText.ts'
import { knownSellCopperFromQuotes } from './knownSellCopper.ts'
import { mergeItemSections } from './sectionMerge.ts'
import { resolvedSectionTitle } from './internalCodeLabel.ts'
import type { SectionPresentation } from './sectionPresentationTypes.ts'
import { presentSection, presentTokenList } from './sectionView.ts'

const CRAFTING_SECTION_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])

export const MATERIAL_RESTORED_SECTION_TITLES = new Set([
  'How to Obtain',
  'Sold By',
  'Dropped By',
  'Lying in the World',
  'From Objects in the World',
  'From Items in Your Bag',
  'Quest Rewards',
  'Recoverable Items',
  'Crafting Recipes',
  'Crafting Recipe',
  'Crafting',
  'Details',
  'Locations',
  'Location',
  'Vendors',
  'Dispatch',
  'NPC Trust',
])

export interface RichTooltipContext {
  assetBaseUrl: string
  scrapedVendorQuotes: ScrapedPriceQuote[]
  sellerReadableShops?: ReadonlyMap<string, string>
  vendorShopAliases?: ReadonlyMap<string, string>
}

function storedDescriptionTexts(item: ItemRecord): string[] {
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()
  const candidates = [item.description, ...item.descriptions.map((entry) => entry.text)].filter(
    (text) => text.trim() !== '',
  )
  const kept: string[] = []
  for (const text of candidates) {
    const norm = normalize(text)
    const existingIndex = kept.findIndex((existing) => {
      const other = normalize(existing)
      return other === norm || other.startsWith(norm) || norm.startsWith(other)
    })
    if (existingIndex >= 0) {
      if (text.length > kept[existingIndex]!.length) kept[existingIndex] = text
      continue
    }
    if (kept.some((existing) => normalize(existing) === norm)) continue
    kept.push(text)
  }
  return kept
}

function presentedSectionNode(
  displayTitle: string,
  presented: SectionPresentation,
  assetBaseUrl: string,
): ReactNode {
  const hasContent =
    presented.chips.length > 0 || presented.storedLines.length > 0 || presented.entries.length > 0
  if (!hasContent) return null
  return (
  <>
    <h3>{displayTitle}</h3>
    <StatsBlock
      assetBaseUrl={assetBaseUrl}
      chips={presented.chips}
      lines={presented.storedLines}
      entries={presented.entries}
    />
  </>
  )
}

function pushAcquisitionSections(
  item: ItemRecord,
  sections: DetailSection[],
  mergedSections: ItemRecord['sections'],
): boolean {
  const sectionTitleSet = new Set(mergedSections.map((entry) => entry.title.trim()))
  const hasCraftingRecipeSection = mergedSections.some((entry) =>
    CRAFTING_SECTION_TITLES.has(entry.title.trim()),
  )
  const hasDispatchSection = mergedSections.some((entry) => /Dispatch/i.test(entry.title.trim()))
  const hasNpcTrustSection = mergedSections.some((entry) => /NPC Trust/i.test(entry.title.trim()))

  const acquisitionItems = item.acquisition
    .filter((entry) => {
      switch (entry.type) {
        case 'vendor':
          return !sectionTitleSet.has('Sold By')
        case 'drop':
          return !sectionTitleSet.has('Dropped By')
        case 'world_location':
          return !sectionTitleSet.has('Lying in the World')
        case 'world_object':
          return !sectionTitleSet.has('From Objects in the World')
        case 'quest':
          return !sectionTitleSet.has('Quest Rewards')
        case 'dispatch':
          return !hasDispatchSection
        case 'npc_trust':
          return !hasNpcTrustSection
        default:
          return true
      }
    })
    .flatMap((entry) => acquisitionLines(entry))
    .filter((line) => {
      if (hasCraftingRecipeSection && /^Crafted\b/i.test(line)) return false
      if (
        (sectionTitleSet.has('Recoverable Items') || sectionTitleSet.has('Sold By')) &&
        /^Buyback from\b/i.test(line)
      ) {
        return false
      }
      return true
    })

  if (acquisitionItems.length === 0) return false

  sections.push({
    kind: 'node',
    title: CATALOG_COPY.acquisition,
    node: (
      <>
        <h3>{CATALOG_COPY.acquisition}</h3>
        <div className={cls(detailStyles, 'tooltip-notes')}>
          {acquisitionItems.map((text) => (
            <p className={cls(detailStyles, 'tooltip-note')} key={text}>
              {text}
            </p>
          ))}
        </div>
      </>
    ),
  })
  return true
}

export interface BuildRichTooltipSectionsOptions {
  restoredSectionTitles?: Set<string>
  unknownAcquisitionText?: string
  leadingSections?: DetailSection[]
}

export function buildRichTooltipSections(
  item: ItemRecord,
  context: RichTooltipContext,
  options: BuildRichTooltipSectionsOptions = {},
): DetailSection[] {
  const restoredTitles = options.restoredSectionTitles ?? MATERIAL_RESTORED_SECTION_TITLES
  const sections: DetailSection[] = [...(options.leadingSections ?? [])]
  const mergedSections = mergeItemSections(item.sections)
  const sectionTitleSet = new Set(mergedSections.map((entry) => entry.title.trim()))

  const priceContext = {
    scrapedQuotes: context.scrapedVendorQuotes,
    knownSellCopper: knownSellCopperFromQuotes(context.scrapedVendorQuotes, item.sellPrice),
    sellerReadableShops: context.sellerReadableShops,
    vendorShopAliases: context.vendorShopAliases,
    vendorFullLines: item.vendorLines,
  }

  const recoverableContext = {
    silverPriceBase: item.metrics.price?.base ?? null,
    vendorQuotes: context.scrapedVendorQuotes,
    knownSellCopper: priceContext.knownSellCopper,
  }

  const descriptionTexts = storedDescriptionTexts(item)
  if (descriptionTexts.length === 1 && descriptionTexts[0]) {
    sections.push({
      kind: 'text',
      title: CATALOG_COPY.description,
      text: descriptionTexts[0],
    })
  } else if (descriptionTexts.length > 1) {
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.description,
      node: (
        <>
          <h3>{CATALOG_COPY.description}</h3>
          <div className={cls(detailStyles, 'tooltip-notes')}>
            {descriptionTexts.map((text) => (
              <p className={cls(detailStyles, 'tooltip-note')} key={text}>
                {text}
              </p>
            ))}
          </div>
        </>
      ),
    })
  }

  let hasAcquisition = pushAcquisitionSections(item, sections, mergedSections)

  for (const section of mergedSections) {
    const title = section.title.trim()
    if (!restoredTitles.has(title)) continue
    if (section.lines.length === 0 && section.lineTokens.length === 0) continue
    const displayTitle = resolvedSectionTitle(section)
    const presented = presentSection(section, {
      ...priceContext,
      ...(title === 'Recoverable Items' ? { recoverable: recoverableContext } : {}),
    })
    const node = presentedSectionNode(displayTitle, presented, context.assetBaseUrl)
    if (!node) continue
    hasAcquisition = true
    sections.push({
      kind: 'node',
      title: displayTitle,
      node,
    })
  }

  if (item.vendorLines.length > 0 && !sectionTitleSet.has('Sold By') && !sectionTitleSet.has('Recoverable Items')) {
    const presented = presentTokenList(item.vendorLines, CATALOG_COPY.vendors, priceContext)
    const node = presentedSectionNode(CATALOG_COPY.vendors, presented, context.assetBaseUrl)
    if (node) {
      hasAcquisition = true
      sections.push({ kind: 'node', title: CATALOG_COPY.vendors, node })
    }
  }

  if (item.questLines.length > 0 && !sectionTitleSet.has('Quest Rewards')) {
    const presented = presentTokenList(item.questLines)
    const node = presentedSectionNode(CATALOG_COPY.questRewards, presented, context.assetBaseUrl)
    if (node) {
      hasAcquisition = true
      sections.push({ kind: 'node', title: CATALOG_COPY.questRewards, node })
    }
  }

  if (!hasAcquisition) {
    sections.push({
      kind: 'text',
      title: CATALOG_COPY.acquisition,
      text: options.unknownAcquisitionText ?? CATALOG_COPY.materialAcquisitionUnknown,
    })
  }

  return sections
}