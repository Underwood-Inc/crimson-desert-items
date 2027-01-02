import { useEffect, useMemo, useState } from 'react'
import { cls, joinClasses } from '../cls.ts'
import styles from './CatalogDetail.module.scss'
import detailStyles from '../components/DetailCard.module.scss'
import { DetailCard, type DetailSection } from '../components/DetailCard.tsx'
import { RefinementGauge, RefinementSingle } from '../components/RefinementGauge.tsx'
import { RefinementPathsOverview } from '../components/RefinementPathsOverview.tsx'
import { StatsBlock, type StatsBlockEntry } from '../components/StatsBlock.tsx'
import { abyssUsableOnMetaLine, CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { acquisitionLines } from '../../molecules/catalog/acquisitionText.ts'
import { categoryLabel } from '../../molecules/catalog/categoryLabels.ts'
import { rarityClass } from '../../molecules/catalog/rarityClass.ts'
import { presentCatalogMetrics } from '../../molecules/item/statPresentation.ts'
import { ItemStatsDisplay } from '../components/ItemStatsDisplay.tsx'
import {
  acquisitionStatusLabel,
  displayUserFacingLabel,
  formatEffectLine,
  resolvedSectionTitle,
} from '../../molecules/catalog/internalCodeLabel.ts'
import { formatUserFacingCopy } from '../../molecules/catalog/presentationCopy.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { buildRefinementView } from '../../molecules/catalog/refinementView.ts'
import { knownSellCopperFromQuotes } from '../../molecules/catalog/knownSellCopper.ts'
import { sellPriceSectionEntry } from '../../molecules/catalog/sellPricePresentation.ts'
import { shouldPresentStandaloneSellPrice } from '../../molecules/catalog/standaloneSellDetail.ts'
import {
  foodTrustPointsEntryCount,
  isFoodTrustSectionTitle,
  structuredListEntryCount,
} from '../../molecules/catalog/compactListPresentation.ts'
import { mergeItemSections } from '../../molecules/catalog/sectionMerge.ts'
import {
  filterLocationTokens,
  locationSectionHasContent,
} from '../../molecules/catalog/locationPresentation.ts'
import { presentSection, presentTokenList } from '../../molecules/catalog/sectionView.ts'
import type { ScrapedPriceQuote } from '../../atoms/craftingCatalog.ts'
import {
  isRefinementStatsSection,
  isStatsSection,
  statsSectionKey,
} from '../../molecules/catalog/statsView.ts'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import { SearchHighlightedText } from '../components/SearchHighlightedText.tsx'

const CRAFTING_SECTION_TITLES = new Set(['Crafting Recipes', 'Crafting Recipe', 'Crafting'])

function presentedStatsEntryCount(presented: ReturnType<typeof presentSection>): number {
  const chipEntries = presented.entries.filter((entry) => entry.kind === 'chip').length
  if (presented.chips.length > 0 && chipEntries === presented.chips.length) {
    const nonChipEntries = presented.entries.length - chipEntries
    return presented.chips.length + nonChipEntries + presented.storedLines.length
  }
  return presented.entries.length + presented.chips.length + presented.storedLines.length
}

export interface MetricCue {
  mark: string
  tone: 'up' | 'down' | 'same' | 'mixed'
}

interface CatalogDetailProps {
  item: ItemRecord
  metricsByKey: Map<string, MetricDefinition>
  categoryImageUrl: string | null
  metricCues?: Record<string, MetricCue>
  refinementScrub?: boolean
  showRefinementPathOverview?: boolean
  refinementLevel?: number
  onRefinementLevelChange?: (level: number) => void
  materialIcon?: (name: string) => string | null
  materialItemId?: (name: string) => string | null
  assetBaseUrl: string
  scrapedVendorQuotes?: ScrapedPriceQuote[]
  sellerReadableShops?: ReadonlyMap<string, string>
  vendorShopAliases?: ReadonlyMap<string, string>
  surface?: 'float' | 'embedded'
  compareCompact?: boolean
}

export function CatalogDetail({
  item,
  metricsByKey,
  categoryImageUrl,
  metricCues,
  refinementScrub = false,
  showRefinementPathOverview = false,
  refinementLevel,
  onRefinementLevelChange,
  materialIcon,
  materialItemId,
  assetBaseUrl,
  scrapedVendorQuotes = [],
  sellerReadableShops,
  vendorShopAliases,
  surface = 'float',
  compareCompact = false,
}: CatalogDetailProps) {
  const priceContext = useMemo(
    () => ({
      scrapedQuotes: scrapedVendorQuotes,
      knownSellCopper: knownSellCopperFromQuotes(scrapedVendorQuotes, item.sellPrice),
      sellerReadableShops,
      vendorShopAliases,
      vendorFullLines: item.vendorLines,
    }),
    [item.sellPrice, item.vendorLines, scrapedVendorQuotes, sellerReadableShops, vendorShopAliases],
  )
  const recoverableContext = useMemo(
    () => ({
      silverPriceBase: item.metrics.price?.base ?? null,
      vendorQuotes: scrapedVendorQuotes,
      knownSellCopper: priceContext.knownSellCopper,
    }),
    [item.metrics.price?.base, priceContext.knownSellCopper, scrapedVendorQuotes],
  )
  const mergedSections = useMemo(() => mergeItemSections(item.sections), [item.sections])
  const sectionTitleSet = useMemo(
    () => new Set(mergedSections.map((entry) => entry.title.trim())),
    [mergedSections],
  )
  const refinement = useMemo(
    () => buildRefinementView(item, metricsByKey, (name) => materialIcon?.(name) ?? null),
    [item, materialIcon, metricsByKey],
  )
  const refinementPathCopy = useMemo(
    () => ({
      materialsPath: CATALOG_COPY.refinementMaterialsPath,
      duplicateGearPath: CATALOG_COPY.refinementDuplicateGearPath,
      alternativePath: CATALOG_COPY.refinementAlternativePath,
      refinementStep: CATALOG_COPY.refinementStepLabel,
    }),
    [],
  )
  const fusionNote = refinement.leftover.some((text) => /^fusion$/i.test(text.trim()))
    ? CATALOG_COPY.refinementFusionNote
    : undefined
  const [localLevel, setLocalLevel] = useState<number | null>(null)
  useEffect(() => {
    setLocalLevel(null)
  }, [item.id])
  const selectedLevel = refinementLevel ?? localLevel ?? refinement.maxLevel
  const setLevel = (level: number) => {
    setLocalLevel(level)
    onRefinementLevelChange?.(level)
  }
  const sections: DetailSection[] = []
  const descriptionTexts = (() => {
    const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()
    const candidates = [
      item.description,
      ...item.descriptions.map((entry) => entry.text),
    ].filter((text) => text.trim() !== '')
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
  })()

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
      accordionSearchTexts: descriptionTexts,
      node: (
        <>
          <h3>{CATALOG_COPY.description}</h3>
          <div className={cls(detailStyles, 'tooltip-notes')}>
            {descriptionTexts.map((text) => (
              <p className={cls(detailStyles, 'tooltip-note')} key={text}>
                <SearchHighlightedText text={text} />
              </p>
            ))}
          </div>
        </>
      ),
    })
  }

  if (item.petMountAcquisition) {
    const acquisition = item.petMountAcquisition
    sections.push({
      kind: 'text',
      title: CATALOG_COPY.acquisitionStatus,
      text: acquisitionStatusLabel(acquisition.status),
    })
    if (acquisition.locationText) {
      sections.push({
        kind: 'text',
        title: CATALOG_COPY.locationText,
        text: acquisition.locationText,
      })
    }
    if (acquisition.acquisitionText) {
      sections.push({
        kind: 'text',
        title: CATALOG_COPY.acquisitionText,
        text: acquisition.acquisitionText,
      })
    }
    if (acquisition.tamingMethod) {
      sections.push({
        kind: 'text',
        title: CATALOG_COPY.tamingMethod,
        text: acquisition.tamingMethod,
      })
    }
  }

  const restoredDetailEntries: StatsBlockEntry[] = [
    item.flags.cannotSell ? ({ kind: 'line' as const, text: CATALOG_COPY.cannotSell }) : null,
    item.flags.destroyedOnBreak
      ? ({ kind: 'line' as const, text: CATALOG_COPY.destroyedOnBreak })
      : null,
    item.flags.hasDlcChip ? ({ kind: 'line' as const, text: CATALOG_COPY.dlcChip }) : null,
    item.flags.isNewInDlc ? ({ kind: 'line' as const, text: CATALOG_COPY.newInDlc }) : null,
    item.buyPrice
      ? ({
          kind: 'chip' as const,
          chip: {
            label: CATALOG_COPY.buyPrice,
            value: '',
            valueCopper: item.buyPrice,
            valueKind: 'price' as const,
          },
        })
      : null,
    item.sellPrice
      ? ({
          kind: 'chip' as const,
          chip: {
            label: CATALOG_COPY.sellPrice,
            value: '',
            valueCopper: item.sellPrice,
            valueKind: 'price' as const,
          },
        })
      : null,
    item.sourceLabel
      ? ({ kind: 'line' as const, text: `${CATALOG_COPY.sourceLabel} ${item.sourceLabel}` })
      : null,
    item.variantOf
      ? ({ kind: 'line' as const, text: `${CATALOG_COPY.variantOf} ${item.variantOf}` })
      : null,
  ].filter((entry) => entry != null) as StatsBlockEntry[]

  if (restoredDetailEntries.length > 0) {
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.restoredDetails,
      providesOwnHeading: false,
      node: <StatsBlock assetBaseUrl={assetBaseUrl} chips={[]} lines={[]} entries={restoredDetailEntries} />,
    })
  }

  const recoverableSection = mergedSections.find((entry) => entry.title.trim() === 'Recoverable Items')
  if (
    shouldPresentStandaloneSellPrice(
      item.flags.cannotSell,
      item.sellPrice,
      sectionTitleSet,
      priceContext.knownSellCopper,
      recoverableSection,
    )
  ) {
    const sellCopper = priceContext.knownSellCopper!
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.sellPrice,
      providesOwnHeading: false,
      node: (
        <StatsBlock
          assetBaseUrl={assetBaseUrl}
          chips={[]}
          lines={[]}
          entries={[sellPriceSectionEntry(sellCopper)]}
        />
      ),
    })
  }

  const metricEntries = Object.entries(item.metrics).filter(
    ([key]) => !(key === 'sockets' && item.abyssGear),
  )

  if (metricEntries.length > 0) {
    const metricGroups = presentCatalogMetrics({
      metrics: Object.fromEntries(metricEntries),
      metricsByKey,
      metricCues,
    })
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.metrics,
      providesOwnHeading: false,
      node: <ItemStatsDisplay groups={metricGroups} assetBaseUrl={assetBaseUrl} />,
    })
  }

  if (item.effects.length > 0) {
    const effectLines = item.effects.map((effect) => formatEffectLine(effect.name, effect.category))
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.effects,
      entryCount: item.effects.length,
      accordionSearchTexts: effectLines,
      providesOwnHeading: false,
      node: (
        <StatsBlock
          assetBaseUrl={assetBaseUrl}
          chips={[]}
          lines={effectLines}
        />
      ),
    })
  }

  if (item.category === 'abyss_gear' && item.usableOn && item.usableOn.length > 0) {
    const usableOnLine = item.usableOn.join(', ')
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.usableOnEquipment,
      accordionSearchTexts: [usableOnLine],
      providesOwnHeading: false,
      node: (
        <p className={joinClasses(cls(detailStyles, 'tooltip-note'), cls(styles, 'abyss-usable-on-line'))}>
          <SearchHighlightedText text={usableOnLine} />
        </p>
      ),
    })
  }

  if (item.abyssGear) {
    const socketMetric = item.metrics.sockets
    const socketLine =
      socketMetric != null
        ? `${socketMetric.base} / ${socketMetric.max} ${CATALOG_COPY.sockets}`
        : `${item.abyssGear.sockets} ${CATALOG_COPY.sockets}`
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.abyssGear,
      providesOwnHeading: false,
      node: (
        <p className={joinClasses(cls(detailStyles, 'tooltip-note'), cls(styles, 'abyss-socket-line'))}>
          {socketLine}
        </p>
      ),
    })
    if (item.abyssGear.preSlotted.length > 0) {
      const preSlottedLines = item.abyssGear.preSlotted.map((slot) =>
        slot.effect ? `${slot.name} — ${slot.effect}` : slot.name,
      )
      sections.push({
        kind: 'node',
        title: CATALOG_COPY.preSlotted,
        entryCount: item.abyssGear.preSlotted.length,
        accordionSearchTexts: preSlottedLines,
        providesOwnHeading: false,
        node: (
          <div className={cls(detailStyles, 'tooltip-notes')}>
            {preSlottedLines.map((line) => (
              <p className={cls(detailStyles, 'tooltip-note')} key={line}>
                <SearchHighlightedText text={line} />
              </p>
            ))}
          </div>
        ),
      })
    }
  }

  const hasCraftingRecipeSection = mergedSections.some((entry) =>
    CRAFTING_SECTION_TITLES.has(entry.title.trim()),
  )
  const hasDispatchSection = mergedSections.some((entry) =>
    /Dispatch/i.test(entry.title.trim()),
  )
  const hasNpcTrustSection = mergedSections.some((entry) =>
    /NPC Trust/i.test(entry.title.trim()),
  )
  const acquisitionEntries = item.acquisition.filter((entry) => {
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
  if (acquisitionEntries.length > 0) {
    const acquisitionItems = acquisitionEntries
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
    if (acquisitionItems.length > 0) {
      sections.push({
        kind: 'node',
        title: CATALOG_COPY.acquisition,
        entryCount: acquisitionItems.length,
        accordionSearchTexts: acquisitionItems,
        providesOwnHeading: false,
        node: (
          <div className={cls(detailStyles, 'tooltip-notes')}>
            {acquisitionItems.map((text) => (
              <p className={cls(detailStyles, 'tooltip-note')} key={text}>
                <SearchHighlightedText text={text} />
              </p>
            ))}
          </div>
        ),
      })
    }
  }

  if (showRefinementPathOverview && refinement.kind === 'gauge' && refinement.altLevels.length > 0) {
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.refinementAlternatives,
      entryCount: refinement.altLevels.length,
      node: (
        <RefinementPathsOverview
          title={CATALOG_COPY.refinementAlternatives}
          levels={refinement.levels}
          pathCopy={refinementPathCopy}
          alternativesHeading={CATALOG_COPY.refinementAlternativePaths}
          fusionNote={fusionNote}
          materialItemId={materialItemId}
        />
      ),
    })
  }

  if (refinement.kind === 'single') {
    const singleLevel = refinement.levels[0]
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.refinement,
      node: (
        <RefinementSingle
          title={CATALOG_COPY.refinement}
          label={refinement.singleLabel}
          lines={refinement.singleText}
          priceLabel={singleLevel?.priceLabel}
          priceSilver={singleLevel?.priceSilver}
          priceText={singleLevel?.price}
          assetBaseUrl={assetBaseUrl}
        />
      ),
    })
  } else if (refinement.kind === 'gauge') {
    const wanted = refinementScrub ? selectedLevel : refinement.maxLevel
    const readout =
      refinement.levels.find((level) => level.level === wanted) ??
      [...refinement.levels].reverse().find((level) => level.level <= wanted) ??
      refinement.levels[refinement.levels.length - 1]
    if (readout) {
      const shown = readout
      const minRefineLabel = refinement.levels[0]?.label ?? `+${refinement.minLevel}`
      const maxRefineLabel =
        refinement.levels[refinement.levels.length - 1]?.label ?? `+${refinement.maxLevel}`
      sections.push({
        kind: 'node',
        title: CATALOG_COPY.refinement,
        accordionBadge: `${minRefineLabel} → ${maxRefineLabel}`,
        providesOwnHeading: true,
        node: (
          <RefinementGauge
            title={CATALOG_COPY.refinement}
            suppressSectionTitle
            interactive={refinementScrub}
            minLevel={refinement.minLevel}
            maxLevel={refinement.maxLevel}
            minLabel={minRefineLabel}
            maxLabel={maxRefineLabel}
            level={shown.level}
            readout={{
              ...shown,
              materials: shown.materials.map((chip) => ({ ...chip, icon: iconUrl(chip.icon, assetBaseUrl) })),
              materialSets: shown.materialSets.map((entry) => ({
                ...entry,
                chips: entry.chips.map((chip) => ({ ...chip, icon: iconUrl(chip.icon, assetBaseUrl) })),
              })),
              alternatives: shown.alternatives.map((alternative) => ({
                ...alternative,
                chips: alternative.chips.map((chip) => ({ ...chip, icon: iconUrl(chip.icon, assetBaseUrl) })),
              })),
            }}
            curves={refinement.curves}
            altLevels={refinement.altLevels}
            artifactLevel={refinement.artifactLevel}
            leftover={refinement.leftover}
            leftoverNotes={refinement.leftoverNotes}
            assetBaseUrl={assetBaseUrl}
            statsLabel={CATALOG_COPY.stats}
            materialsLabel={CATALOG_COPY.materials}
            orLabel={CATALOG_COPY.or}
            alternativesHeading={CATALOG_COPY.refinementAlternativePaths}
            pathCopy={refinementPathCopy}
            reachedFromLabel={CATALOG_COPY.reachedFrom}
            altMarkerLabel={CATALOG_COPY.duplicateGearPath}
            artifactMarkerLabel={CATALOG_COPY.abyssArtifactFirst}
            materialItemId={materialItemId}
            onLevelChange={setLevel}
          />
        ),
      })
    }
  }

  const questRewardTokens = new Set(
    (mergedSections.find((entry) => entry.title.trim() === 'Quest Rewards')?.lineTokens ?? []).map(
      (token) => (typeof token === 'number' ? String(token) : token.trim()),
    ),
  )
  const acquisitionLocationTokens = new Set(
    item.acquisition.flatMap((entry) =>
      entry.type === 'world_location'
        ? (entry.locations ?? []).map((location) => location.trim()).filter(Boolean)
        : [],
    ),
  )

  const seenStats = new Set<string>()
  for (let section of mergedSections) {
    if (section.lines.length === 0 && section.lineTokens.length === 0) continue
    if (/^refinement\b/i.test(section.title.trim())) continue
    if (isRefinementStatsSection(section)) continue
    if (item.abyssGear && section.title.trim() === 'Sockets') continue
    const displayTitle = resolvedSectionTitle(section)
    const sectionTitle = section.title.trim()
    if (sectionTitle === 'Location' && sectionTitleSet.has('Locations')) continue
    if (
      sectionTitle === 'Locations' &&
      (questRewardTokens.size > 0 || acquisitionLocationTokens.size > 0)
    ) {
      let lineTokens =
        questRewardTokens.size > 0
          ? filterLocationTokens(
              section.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token)),
              questRewardTokens,
            )
          : section.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token))
      if (acquisitionLocationTokens.size > 0) {
        lineTokens = lineTokens.filter(
          (token) => !acquisitionLocationTokens.has(typeof token === 'number' ? String(token) : token.trim()),
        )
      }
      if (lineTokens.length === 0 || !locationSectionHasContent(lineTokens)) continue
      section = { ...section, lineTokens, lines: [] }
    }
    if (
      refinement.kind === 'gauge' &&
      (sectionTitle === 'Stats' || sectionTitle === 'Socket Stats' || sectionTitle === 'Refinement')
    ) {
      continue
    }
    if (
      sectionTitle === 'Vendors' &&
      (sectionTitleSet.has('Recoverable Items') || sectionTitleSet.has('Sold By'))
    ) {
      continue
    }
    if (isStatsSection(section)) {
      const key = statsSectionKey(section)
      if (seenStats.has(key)) continue
      seenStats.add(key)
    }
    const presented = presentSection(section, {
      ...priceContext,
      ...(sectionTitle === 'Recoverable Items' ? { recoverable: recoverableContext } : {}),
    })
    const structuredCount = structuredListEntryCount(presented)
    const entryCount = isFoodTrustSectionTitle(sectionTitle)
      ? foodTrustPointsEntryCount(presented)
      : structuredCount > 0
        ? structuredCount
        : presentedStatsEntryCount(presented)
    sections.push({
      kind: 'node',
      title: displayTitle,
      providesOwnHeading: false,
      entryCount: entryCount > 0 ? entryCount : undefined,
      node: (
        <StatsBlock
          assetBaseUrl={assetBaseUrl}
          chips={presented.chips}
          lines={presented.storedLines}
          entries={presented.entries}
        />
      ),
    })
  }

  const renderedSectionTitles = new Set(
    sections.map((entry) => entry.title?.trim()).filter((title): title is string => Boolean(title)),
  )
  for (const walkthrough of item.walkthroughs) {
    if (!walkthrough.text.trim()) continue
    const walkthroughTitle = displayUserFacingLabel(
      (walkthrough.sectionType || CATALOG_COPY.walkthrough).trim(),
    )
    if (sectionTitleSet.has(walkthroughTitle) || renderedSectionTitles.has(walkthroughTitle)) {
      continue
    }
    sections.push({
      kind: 'text',
      title: walkthroughTitle,
      text: formatUserFacingCopy(walkthrough.text),
    })
    renderedSectionTitles.add(walkthroughTitle)
  }

  if (item.mapPoints.length > 0) {
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.mapPoints,
      entryCount: item.mapPoints.length,
      providesOwnHeading: false,
      node: (
        <StatsBlock
          assetBaseUrl={assetBaseUrl}
          chips={[]}
          lines={item.mapPoints.map((point) => `${point.x}, ${point.y}`)}
        />
      ),
    })
  }

  if (item.vendorLines.length > 0 && !sectionTitleSet.has('Sold By') && !sectionTitleSet.has('Recoverable Items')) {
    const presented = presentTokenList(item.vendorLines, CATALOG_COPY.vendors, priceContext)
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.vendors,
      entryCount: presentedStatsEntryCount(presented),
      providesOwnHeading: false,
      node: (
        <StatsBlock
          assetBaseUrl={assetBaseUrl}
          chips={presented.chips}
          lines={presented.storedLines}
          entries={presented.entries}
        />
      ),
    })
  }

  if (item.questLines.length > 0 && !sectionTitleSet.has('Quest Rewards')) {
    const presented = presentTokenList(item.questLines)
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.questRewards,
      entryCount: presentedStatsEntryCount(presented),
      providesOwnHeading: false,
      node: (
        <StatsBlock
          assetBaseUrl={assetBaseUrl}
          chips={presented.chips}
          lines={presented.storedLines}
          entries={presented.entries}
        />
      ),
    })
  }

  if (item.craftingAlternatives.length > 0 && !hasCraftingRecipeSection) {
    const craftingAltLines = item.craftingAlternatives.map((entry) => {
      const body = (entry.names && entry.names.length > 0 ? entry.names : [entry.text]).join(', ')
      return entry.label ? `${entry.label}: ${body}` : body
    })
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.craftingAlternatives,
      entryCount: item.craftingAlternatives.length,
      accordionSearchTexts: craftingAltLines,
      providesOwnHeading: false,
      node: (
        <div className={cls(detailStyles, 'tooltip-notes')}>
          {craftingAltLines.map((line) => (
            <p className={cls(detailStyles, 'tooltip-note')} key={line}>
              <SearchHighlightedText text={line} />
            </p>
          ))}
        </div>
      ),
    })
  }

  const usable =
    item.usableBy.length > 0
      ? `${CATALOG_COPY.usableBy} ${item.usableBy.join(', ')}`
      : CATALOG_COPY.noCharacterRestriction
  const usableOnMeta = abyssUsableOnMetaLine(item.usableOn)

  return (
    <DetailCard
      title={item.name}
      titleClassName={rarityClass(item.rarity)}
      metaLines={[
        {
          text: [item.rarity, item.tier, item.subcategory ?? categoryLabel(item.category)]
            .filter(Boolean)
            .join(' · '),
          imageUrl: categoryImageUrl,
          missingImageText: categoryImageUrl ? undefined : CATALOG_COPY.noCategoryImage,
        },
        `${usable}${usableOnMeta ? ` · ${usableOnMeta}` : ''}${item.flags.isDlc ? ` · ${CATALOG_COPY.dlc}` : ''}${
          item.flags.isQuestReward ? ` · ${CATALOG_COPY.questReward}` : ''
        }`,
      ]}
      imageUrl={iconUrl(item.icon, assetBaseUrl)}
      imageFallback={CATALOG_COPY.noIcon}
      sections={sections}
      className={rarityClass(item.rarity)}
      surface={surface}
      compareCompact={compareCompact}
      detailAccordionResetKey={!compareCompact ? item.id : undefined}
    />
  )
}
