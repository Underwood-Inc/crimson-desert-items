import { GroupGrid } from '../components/GroupGrid.tsx'
import {
  CATALOG_COPY,
  emptyResultsExplanation,
  groupCountText,
  rarityBreakdownText,
} from '../../molecules/catalog/catalogCopy.ts'
import { categoryLabel, slotGroupLabel } from '../../molecules/catalog/categoryLabels.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import type { DrillPath, GroupLevel, GroupSummary } from '../../atoms/catalogList.ts'

interface CatalogGroupsProps {
  level: GroupLevel
  groups: GroupSummary[]
  drill: DrillPath
  categoryImages: Record<string, string | null>
  slotImages: Record<string, string | null>
  itemTypeImages: Record<string, string | null>
  onDrill: (next: DrillPath) => void
  footerText: string
  hintText: string
  search: string
  onClearFilters: () => void
  assetBaseUrl: string
}

function groupImage(icon: string | null | undefined, assetBaseUrl: string) {
  return {
    imageUrl: iconUrl(icon ?? null, assetBaseUrl),
    missingImageText: icon ? undefined : CATALOG_COPY.noCategoryImage,
  }
}

function categoryImage(
  category: string,
  categoryImages: Record<string, string | null>,
  assetBaseUrl: string,
) {
  return groupImage(categoryImages[category], assetBaseUrl)
}

export function slotImageKey(category: string, slot: string | null): string {
  return `${category}\t${slot ?? ''}`
}

export function itemTypeImageKey(category: string, slot: string | null, tier: string | null): string {
  return `${category}\t${slot ?? ''}\t${tier ?? ''}`
}

export function CatalogGroups({
  level,
  groups,
  drill,
  categoryImages,
  slotImages,
  itemTypeImages,
  onDrill,
  footerText,
  hintText,
  search,
  onClearFilters,
  assetBaseUrl,
}: CatalogGroupsProps) {
  const crumbs: Array<{
    label: string
    onClick: () => void
    imageUrl?: string | null
    missingImageText?: string
  }> = [
    {
      label: CATALOG_COPY.allCategories,
      onClick: () => onDrill({ category: null, slot: null, itemType: null }),
    },
  ]
  if (drill.category) {
    crumbs.push({
      label: categoryLabel(drill.category),
      onClick: () => onDrill({ category: drill.category, slot: null, itemType: null }),
      ...categoryImage(drill.category, categoryImages, assetBaseUrl),
    })
  }
  if (drill.category && drill.slot !== null) {
    crumbs.push({
      label: slotGroupLabel(drill.slot || null),
      onClick: () =>
        onDrill({ category: drill.category, slot: drill.slot, itemType: null }),
      ...groupImage(drill.category ? slotImages[slotImageKey(drill.category, drill.slot || null)] : null, assetBaseUrl),
    })
  }

  return (
    <GroupGrid
      navLabel={CATALOG_COPY.groupNav}
      crumbs={crumbs}
      emptyState={{
        heading: CATALOG_COPY.emptyHeading,
        explanation: emptyResultsExplanation(search),
        actionLabel: CATALOG_COPY.clearFilters,
        onAction: onClearFilters,
      }}
      footerText={footerText}
      hintText={hintText}
      cards={groups.map((group) => ({
        key: `${level}-${group.key || 'none'}`,
        title: group.label,
        countText: groupCountText(group.count),
        detailText: rarityBreakdownText(group.rarities, group.unrated),
        ...(level === 'category' ? categoryImage(group.key, categoryImages, assetBaseUrl) : {}),
        ...(level === 'slot' && drill.category
          ? groupImage(slotImages[slotImageKey(drill.category, group.key || null)], assetBaseUrl)
          : {}),
        ...(level === 'itemType' && drill.category
          ? groupImage(
              itemTypeImages[itemTypeImageKey(drill.category, drill.slot, group.key || null)],
              assetBaseUrl,
            )
          : {}),
        onClick: () => {
          if (level === 'category') {
            onDrill({ category: group.key, slot: null, itemType: null })
          } else if (level === 'slot') {
            onDrill({ category: drill.category, slot: group.key, itemType: null })
          } else {
            onDrill({ category: drill.category, slot: drill.slot, itemType: group.key })
          }
        },
      }))}
    />
  )
}
