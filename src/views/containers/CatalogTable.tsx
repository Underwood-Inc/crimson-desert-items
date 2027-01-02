import { SortableTable } from '../components/SortableTable.tsx'
import { TableRow } from '../components/TableRow.tsx'
import { clsAllowGlobal } from '../cls.ts'
import appStyles from '../App.module.scss'
import catalogStyles from './CatalogTable.module.scss'
import {
  CATALOG_COPY,
  emptyResultsExplanation,
  groupCountText,
  formatAbyssUsableOnDisplay,
  tableColumns,
} from '../../molecules/catalog/catalogCopy.ts'
import { MetricPrice } from '../components/Price.tsx'
import { formatMetricValue } from '../../molecules/catalog/metricFormat.ts'
import { acquisitionStatusLabel } from '../../molecules/catalog/internalCodeLabel.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { rarityClass } from '../../molecules/catalog/rarityClass.ts'
import type { ListItem, ListRow } from '../../atoms/catalogList.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { MetricValueSource } from '../../atoms/metricValue.ts'
import type { SortDirection, SortKey } from '../../atoms/catalogQuery.ts'
import { useCallback } from 'react'
import { useDetailTooltip } from '../tooltip/DetailTooltipHost.tsx'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'

const NARROW_TABLE_QUERY = '(max-width: 1100px)'

function cellClass(...tokens: Array<string | false | undefined>) {
  return clsAllowGlobal(appStyles, catalogStyles, ...tokens)
}

interface CatalogTableProps {
  onOpenItem: (itemId: string) => void
  rows: ListRow[]
  metric: MetricDefinition | undefined
  valueSource: MetricValueSource
  sortKey: SortKey
  sortDirection: SortDirection
  categoryImages: Record<string, string | null>
  showAcquisition: boolean
  showUsableOn: boolean
  onSort: (sortKey: SortKey) => void
  footerText: string
  hintText: string
  search: string
  onClearFilters: () => void
  assetBaseUrl: string
}

function CatalogItemRow({
  item,
  rank,
  metric,
  valueSource,
  categoryImages,
  showAcquisition,
  showUsableOn,
  assetBaseUrl,
  onOpenItem,
}: {
  item: ListItem
  rank: number | null
  metric: MetricDefinition | undefined
  valueSource: MetricValueSource
  categoryImages: Record<string, string | null>
  showAcquisition: boolean
  showUsableOn: boolean
  assetBaseUrl: string
  onOpenItem: (itemId: string) => void
}) {
  const categoryIcon = categoryImages[item.category] ?? null
  const narrowTable = useMediaQuery(NARROW_TABLE_QUERY)
  const compactUsableOnRow = showUsableOn && narrowTable
  const tooltip = useDetailTooltip()
  const metricValues = metric ? item.metrics[metric.key] : undefined
  const metricValue = metricValues
    ? valueSource === 'base'
      ? metricValues.base
      : metricValues.max
    : null

  return (
    <TableRow
      active={tooltip.activeId === item.id || tooltip.pinnedIds.includes(item.id)}
      imageUrl={iconUrl(item.icon, assetBaseUrl)}
      imageFallback={CATALOG_COPY.emptyValue}
      cells={
        showAcquisition
          ? [
              {
                key: 'name',
                text: `${rank !== null ? `${rank}. ` : ''}${item.name}`,
                className: cellClass('item-name', rarityClass(item.rarity)),
              },
              {
                key: 'acquisitionStatus',
                text:
                  item.petMountAcquisition?.status != null
                    ? acquisitionStatusLabel(item.petMountAcquisition.status)
                    : CATALOG_COPY.emptyValue,
                className: cellClass('muted', 'acquisition-cell', 'acquisition-status'),
              },
              {
                key: 'locationText',
                text: item.petMountAcquisition?.locationText ?? CATALOG_COPY.emptyValue,
                className: cellClass('muted', 'acquisition-cell'),
              },
              {
                key: 'acquisitionText',
                text: item.petMountAcquisition?.acquisitionText ?? CATALOG_COPY.emptyValue,
                className: cellClass('muted', 'acquisition-cell'),
              },
              {
                key: 'tamingMethod',
                text: item.petMountAcquisition?.tamingMethod ?? CATALOG_COPY.emptyValue,
                className: cellClass('muted', 'acquisition-cell'),
              },
            ]
          : showUsableOn
            ? [
                {
                  key: 'name',
                  text: `${rank !== null ? `${rank}. ` : ''}${item.name}`,
                  className: cellClass('item-name', 'col-usable-on-name', rarityClass(item.rarity)),
                },
                {
                  key: 'usableOn',
                  text: formatAbyssUsableOnDisplay(item.usableOn),
                  className: cellClass('muted', 'col-usable-on'),
                },
                ...(compactUsableOnRow
                  ? []
                  : [
                      {
                        key: 'rarity',
                        text: item.rarity ?? CATALOG_COPY.emptyValue,
                        className: cellClass('muted', 'col-optional', rarityClass(item.rarity)),
                      },
                    ]),
                {
                  key: 'metric',
                  text:
                    metric && metricValue != null
                      ? formatMetricValue(metricValue, metric.unit)
                      : CATALOG_COPY.emptyValue,
                  node:
                    metric && metricValue != null ? (
                      <MetricPrice value={metricValue} unit={metric.unit} assetBaseUrl={assetBaseUrl} />
                    ) : undefined,
                  className: cellClass('muted', compactUsableOnRow && 'col-usable-on-metric'),
                },
                ...(compactUsableOnRow
                  ? []
                  : [
                      {
                        key: 'flags',
                        text:
                          [item.isDlc ? CATALOG_COPY.dlc : null, item.isQuestReward ? CATALOG_COPY.quest : null]
                            .filter(Boolean)
                            .join(' · ') || CATALOG_COPY.emptyValue,
                        className: cellClass('muted', 'col-optional'),
                      },
                    ]),
              ]
            : [
              {
                key: 'name',
                text: `${rank !== null ? `${rank}. ` : ''}${item.name}`,
                className: cellClass('item-name', rarityClass(item.rarity)),
              },
              {
                key: 'category',
                text: item.categoryLabel,
                className: cellClass('muted', 'col-optional', 'col-category'),
                imageUrl: iconUrl(categoryIcon, assetBaseUrl),
                missingImageText: categoryIcon ? undefined : CATALOG_COPY.noCategoryImage,
              },
              { key: 'slot', text: item.slotLabel, className: cellClass('muted') },
              { key: 'itemType', text: item.itemTypeLabel, className: cellClass('muted', 'col-optional') },
              {
                key: 'rarity',
                text: item.rarity ?? CATALOG_COPY.emptyValue,
                className: cellClass('muted', 'col-optional', rarityClass(item.rarity)),
              },
              {
                key: 'usableBy',
                text: item.usableBy.length > 0 ? item.usableBy.join(', ') : CATALOG_COPY.anyCharacter,
                className: cellClass('muted', 'col-optional'),
              },
              {
                key: 'metric',
                text:
                  metric && metricValue != null
                    ? formatMetricValue(metricValue, metric.unit)
                    : CATALOG_COPY.emptyValue,
                node:
                  metric && metricValue != null ? (
                    <MetricPrice value={metricValue} unit={metric.unit} assetBaseUrl={assetBaseUrl} />
                  ) : undefined,
                className: cellClass('muted'),
              },
              {
                key: 'flags',
                text:
                  [item.isDlc ? CATALOG_COPY.dlc : null, item.isQuestReward ? CATALOG_COPY.quest : null]
                    .filter(Boolean)
                    .join(' · ') || CATALOG_COPY.emptyValue,
                className: cellClass('muted', 'col-optional'),
              },
            ]
      }
      pinLabel={CATALOG_COPY.pinItem}
      onPointerEnter={(element) => tooltip.showFromPointer(item.id, element)}
      onPointerLeave={() => tooltip.hideFromPointer()}
      onFocus={(element) => tooltip.showFromFocus(item.id, element)}
      onBlur={() => tooltip.hideFromFocus()}
      onOpen={() => {
        if (tooltip.openItemDetails) tooltip.openItemDetails(item.id)
        else onOpenItem(item.id)
      }}
      onPin={(element) => tooltip.togglePinned(item.id, element)}
    />
  )
}

type CatalogVirtualRow =
  | { id: string; kind: 'group'; groupLabel: string; groupCountText: string }
  | { id: string; kind: 'item'; listRow: Extract<ListRow, { kind: 'item' }> }

export function CatalogTable({
  rows,
  metric,
  valueSource,
  sortKey,
  sortDirection,
  categoryImages,
  showAcquisition,
  showUsableOn,
  onSort,
  footerText,
  hintText,
  search,
  onClearFilters,
  assetBaseUrl,
  onOpenItem,
}: CatalogTableProps) {
  const narrowTable = useMediaQuery(NARROW_TABLE_QUERY)
  const metricSortKey = metric?.key ?? 'metric'
  const usableOnRowHeight = showUsableOn && narrowTable ? 76 : 52
  const virtualRows: CatalogVirtualRow[] = rows.map((row) =>
    row.kind === 'group'
      ? {
          id: row.id,
          kind: 'group',
          groupLabel: row.label,
          groupCountText: groupCountText(row.count),
        }
      : {
          id: row.id,
          kind: 'item',
          listRow: row,
        },
  )

  const renderItemRow = useCallback(
    (row: CatalogVirtualRow) => {
      if (row.kind !== 'item') return null
      const { item, rank } = row.listRow
      return (
        <CatalogItemRow
          item={item}
          rank={rank}
          metric={metric}
          valueSource={valueSource}
          categoryImages={categoryImages}
          showAcquisition={showAcquisition}
          showUsableOn={showUsableOn}
          assetBaseUrl={assetBaseUrl}
          onOpenItem={onOpenItem}
        />
      )
    },
    [
      assetBaseUrl,
      categoryImages,
      metric,
      onOpenItem,
      showAcquisition,
      showUsableOn,
      valueSource,
    ],
  )

  return (
    <SortableTable
      columns={tableColumns(metricSortKey, metric?.label, showAcquisition, showUsableOn)}
      layoutClassName={
        showAcquisition ? 'has-acquisition' : showUsableOn ? 'has-usable-on' : undefined
      }
      itemRowHeight={showAcquisition ? 112 : usableOnRowHeight}
      showAcquisition={showAcquisition}
      showUsableOn={showUsableOn}
      metricSortKey={metricSortKey}
      metricLabel={metric?.label}
      sortKey={sortKey}
      sortDirection={sortDirection}
      onSort={onSort}
      rows={virtualRows}
      renderItemRow={renderItemRow}
      emptyState={{
        heading: CATALOG_COPY.emptyHeading,
        explanation: emptyResultsExplanation(search),
        actionLabel: CATALOG_COPY.clearFilters,
        onAction: onClearFilters,
      }}
      footerText={footerText}
      hintText={hintText}
    />
  )
}
