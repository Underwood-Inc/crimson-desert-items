import { useEffect, useMemo, useState } from 'react'
import { DetailCard, type DetailSection } from '../components/DetailCard.tsx'
import { RefinementGauge, RefinementSingle } from '../components/RefinementGauge.tsx'
import { CATALOG_COPY } from '../data/catalogCopy.ts'
import {
  acquisitionLines,
  categoryLabel,
  formatMetricValue,
  iconUrl,
  rarityClass,
} from '../data/format.ts'
import { buildRefinementView } from '../data/refinementView.ts'
import type { ItemRecord, MetricDefinition } from '../data/types.ts'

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
  refinementLevel?: number
  onRefinementLevelChange?: (level: number) => void
  materialIcon?: (name: string) => string | null
}

export function CatalogDetail({
  item,
  metricsByKey,
  categoryImageUrl,
  metricCues,
  refinementScrub = false,
  refinementLevel,
  onRefinementLevelChange,
  materialIcon,
}: CatalogDetailProps) {
  const refinement = useMemo(
    () => buildRefinementView(item, metricsByKey, (name) => materialIcon?.(name) ?? null),
    [item, materialIcon, metricsByKey],
  )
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
  const descriptionTexts = [
    item.description,
    ...item.descriptions.map((entry) => entry.text),
  ].filter((text, index, all) => text.trim() !== '' && all.indexOf(text) === index)

  if (descriptionTexts.length === 1 && descriptionTexts[0]) {
    sections.push({
      kind: 'text',
      title: CATALOG_COPY.description,
      text: descriptionTexts[0],
    })
  } else if (descriptionTexts.length > 1) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.description,
      items: descriptionTexts,
    })
  }

  if (item.petMountAcquisition) {
    const acquisition = item.petMountAcquisition
    sections.push({
      kind: 'text',
      title: CATALOG_COPY.acquisitionStatus,
      text: acquisition.status,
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

  const restoredDetails = [
    item.flags.cannotSell ? CATALOG_COPY.cannotSell : null,
    item.flags.destroyedOnBreak ? CATALOG_COPY.destroyedOnBreak : null,
    item.flags.hasDlcChip ? CATALOG_COPY.dlcChip : null,
    item.flags.isNewInDlc ? CATALOG_COPY.newInDlc : null,
    item.buyPrice ? `${CATALOG_COPY.buyPrice} ${item.buyPrice}` : null,
    item.sellPrice ? `${CATALOG_COPY.sellPrice} ${item.sellPrice}` : null,
    item.sourceLabel ? `${CATALOG_COPY.sourceLabel} ${item.sourceLabel}` : null,
    item.variantOf ? `${CATALOG_COPY.variantOf} ${item.variantOf}` : null,
  ].filter((line): line is string => Boolean(line))

  if (restoredDetails.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.restoredDetails,
      items: restoredDetails,
    })
  }

  const metricEntries = Object.entries(item.metrics)

  if (metricEntries.length > 0) {
    sections.push({
      kind: 'table',
      title: CATALOG_COPY.metrics,
      columns: [CATALOG_COPY.metric, CATALOG_COPY.base, CATALOG_COPY.max],
      rows: metricEntries.map(([key, value]) => {
        const definition = metricsByKey.get(key)
        const cue = metricCues?.[key]
        const maxText = formatMetricValue(value.max, definition?.unit ?? 'flat')
        return [
          definition?.label ?? key,
          formatMetricValue(value.base, definition?.unit ?? 'flat'),
          cue ? { text: maxText, mark: cue.mark, tone: cue.tone } : maxText,
        ]
      }),
    })
  }

  if (item.effects.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.effects,
      items: item.effects.map((effect) => effect.name),
    })
  }

  if (item.abyssGear) {
    sections.push({
      kind: 'text',
      title: CATALOG_COPY.abyssGear,
      text: `${item.abyssGear.sockets} ${CATALOG_COPY.sockets}`,
    })
    if (item.abyssGear.preSlotted.length > 0) {
      sections.push({
        kind: 'list',
        title: CATALOG_COPY.preSlotted,
        items: item.abyssGear.preSlotted.map((slot) =>
          slot.effect ? `${slot.name} — ${slot.effect}` : slot.name,
        ),
      })
    }
  }

  if (refinement.kind === 'single') {
    sections.push({
      kind: 'node',
      title: CATALOG_COPY.refinement,
      node: <RefinementSingle title={CATALOG_COPY.refinement} label={refinement.singleLabel} lines={refinement.singleText} />,
    })
  } else if (refinement.kind === 'gauge') {
    const wanted = refinementScrub ? selectedLevel : refinement.maxLevel
    const readout =
      refinement.levels.find((level) => level.level === wanted) ??
      [...refinement.levels].reverse().find((level) => level.level <= wanted) ??
      refinement.levels[refinement.levels.length - 1]
    if (readout) {
      const shown = readout
      sections.push({
        kind: 'node',
        title: CATALOG_COPY.refinement,
        node: (
          <RefinementGauge
            title={CATALOG_COPY.refinement}
            interactive={refinementScrub}
            minLevel={refinement.minLevel}
            maxLevel={refinement.maxLevel}
            minLabel={refinement.levels[0]?.label ?? `+${refinement.minLevel}`}
            maxLabel={refinement.levels[refinement.levels.length - 1]?.label ?? `+${refinement.maxLevel}`}
            level={shown.level}
            readout={{
              ...shown,
              materials: shown.materials.map((chip) => ({ ...chip, icon: iconUrl(chip.icon) })),
              materialSets: shown.materialSets.map((entry) => ({
                ...entry,
                chips: entry.chips.map((chip) => ({ ...chip, icon: iconUrl(chip.icon) })),
              })),
              alternatives: shown.alternatives.map((alternative) => ({
                ...alternative,
                chips: alternative.chips.map((chip) => ({ ...chip, icon: iconUrl(chip.icon) })),
              })),
            }}
            curves={refinement.curves}
            altLevels={refinement.altLevels}
            artifactLevel={refinement.artifactLevel}
            leftover={refinement.leftover}
            leftoverNotes={refinement.leftoverNotes}
            statsLabel={CATALOG_COPY.stats}
            materialsLabel={CATALOG_COPY.materials}
            orLabel={CATALOG_COPY.or}
            reachedFromLabel={CATALOG_COPY.reachedFrom}
            levelLabel={CATALOG_COPY.level}
            altMarkerLabel={CATALOG_COPY.duplicateGearPath}
            artifactMarkerLabel={CATALOG_COPY.abyssArtifactFirst}
            onLevelChange={setLevel}
          />
        ),
      })
    }
  }

  if (item.acquisition.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.acquisition,
      items: item.acquisition.flatMap((entry) => acquisitionLines(entry)),
    })
  }

  for (const section of item.sections) {
    if (section.lines.length === 0) continue
    if (/^refinement\b/i.test(section.title.trim())) continue
    if (section.title.trim() === 'Stats' && section.lineTokens[0]?.trim() === 'Refinement') continue
    sections.push({
      kind: 'list',
      title: section.title,
      items: section.lines,
    })
  }

  for (const walkthrough of item.walkthroughs) {
    if (!walkthrough.text.trim()) continue
    sections.push({
      kind: 'text',
      title: walkthrough.sectionType || CATALOG_COPY.walkthrough,
      text: walkthrough.text,
    })
  }

  if (item.mapPoints.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.mapPoints,
      items: item.mapPoints.map((point) => `${point.x}, ${point.y}`),
    })
  }

  if (item.vendorLines.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.vendors,
      items: item.vendorLines,
    })
  }

  if (item.questLines.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.questRewards,
      items: item.questLines,
    })
  }

  if (item.craftingAlternatives.length > 0) {
    sections.push({
      kind: 'list',
      title: CATALOG_COPY.craftingAlternatives,
      items: item.craftingAlternatives.map((entry) =>
        entry.label ? `${entry.label}: ${entry.text}` : entry.text,
      ),
    })
  }

  const usable =
    item.usableBy.length > 0
      ? `${CATALOG_COPY.usableBy} ${item.usableBy.join(', ')}`
      : CATALOG_COPY.noCharacterRestriction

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
        `${usable}${item.flags.isDlc ? ` · ${CATALOG_COPY.dlc}` : ''}${
          item.flags.isQuestReward ? ` · ${CATALOG_COPY.questReward}` : ''
        }`,
      ]}
      imageUrl={iconUrl(item.icon)}
      imageFallback={CATALOG_COPY.noIcon}
      sections={sections}
    />
  )
}
