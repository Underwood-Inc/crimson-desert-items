import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { FoodTrustRow } from '../../molecules/catalog/foodTrustPresentation.ts'
import {
  compareFoodTrustNames,
  compareFoodTrustPoints,
  foodTrustRowMatchesSearch,
} from '../../molecules/catalog/foodTrustPresentation.ts'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { foodTrustTableSpecs } from '../../molecules/ui/tableColumnPresets.ts'
import type { TableSortColumn } from '../../molecules/ui/tableDataSort.ts'
import { cls, joinClasses } from '../cls.ts'
import { useClientTableQuery } from '../hooks/useClientTableQuery.ts'
import { CatalogItemAnchor } from './CatalogItemAnchor.tsx'
import styles from './FoodTrustPointsTable.module.scss'
import detailTableStyles from './DetailEntryTable.module.scss'
import { ResizableHtmlTable, ResizableHtmlTh } from './ResizableHtmlTable.tsx'
import { SearchHighlightedText } from './SearchHighlightedText.tsx'
import { SortColumnHeader } from './SortColumnHeader.tsx'
import { TableSearchField } from './TableSearchField.tsx'
import { ThumbLabel } from './ThumbLabel.tsx'
import { FoodTrustFavoriteCallout } from './FoodTrustFavoriteCallout.tsx'

const SORT_COLUMNS: TableSortColumn<FoodTrustRow>[] = [
  { key: 'item', compare: compareFoodTrustNames },
  { key: 'points', compare: compareFoodTrustPoints },
]

const DEFAULT_SORT = { columnKey: 'points', direction: 'desc' as const }
const VIRTUAL_ROW_HEIGHT_PX = 46
const VIRTUALIZE_MIN_ROWS = 12

export interface FoodTrustPointsTableProps {
  rows: FoodTrustRow[]
  headerFavorite?: { name: string; points: number } | null
  assetBaseUrl: string
  materialItemId?: (name: string) => string | null
  materialIcon?: (name: string) => string | null
}

export function FoodTrustPointsTable({
  rows,
  headerFavorite,
  assetBaseUrl,
  materialItemId,
  materialIcon,
}: FoodTrustPointsTableProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const { sort, onSort, query, setQuery, rows: visibleRows } = useClientTableQuery({
    rows,
    columns: SORT_COLUMNS,
    defaultSort: DEFAULT_SORT,
    searchMatch: foodTrustRowMatchesSearch,
    initialDirectionForColumn: (columnKey) => (columnKey === 'points' ? 'desc' : 'asc'),
  })

  const shouldVirtualize = visibleRows.length >= VIRTUALIZE_MIN_ROWS
  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? visibleRows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => VIRTUAL_ROW_HEIGHT_PX,
    overscan: 10,
  })

  function renderRow(row: FoodTrustRow, rowKey: string) {
    const itemId = materialItemId?.(row.name) ?? null
    const iconPath = materialIcon?.(row.name) ?? null
    const imageUrl = iconPath ? iconUrl(iconPath, assetBaseUrl) : null
    return (
      <tr className={cls(detailTableStyles, 'detail-entry-table__row')} key={rowKey}>
        <td
          className={joinClasses(
            cls(detailTableStyles, 'detail-entry-table__td'),
            cls(detailTableStyles, 'detail-entry-table__td--primary'),
            cls(styles, 'food-trust-table__item-cell'),
          )}
        >
          <CatalogItemAnchor itemId={itemId}>
            <ThumbLabel text={row.name} imageUrl={imageUrl} missingImageText={itemId ? undefined : undefined} highlightSearch />
          </CatalogItemAnchor>
          {row.favoriteTrustPoints != null ? (
            <span className={cls(styles, 'food-trust-table__favorite-marker')}>
              (Favorite +{row.favoriteTrustPoints})
            </span>
          ) : null}
        </td>
        <td
          className={joinClasses(
            cls(detailTableStyles, 'detail-entry-table__td'),
            cls(detailTableStyles, 'detail-entry-table__td--align-right'),
            cls(styles, 'food-trust-table__points-cell'),
          )}
        >
          <span className={cls(detailTableStyles, 'detail-entry-table__chance-badge')}>
            <SearchHighlightedText text={row.pointsLabel} />
          </span>
        </td>
      </tr>
    )
  }

  function renderBodyRows() {
    if (!shouldVirtualize) {
      return visibleRows.map((row) => renderRow(row, row.name))
    }
    const virtualItems = virtualizer.getVirtualItems()
    const topSpacer = virtualItems[0]?.start ?? 0
    const bottomSpacer = virtualizer.getTotalSize() - (virtualItems[virtualItems.length - 1]?.end ?? 0)
    return (
      <>
        {topSpacer > 0 ? (
          <tr aria-hidden="true" className={cls(styles, 'food-trust-table__spacer')}>
            <td colSpan={2} style={{ height: `${topSpacer}px`, padding: 0, border: 0 }} />
          </tr>
        ) : null}
        {virtualItems.map((virtualRow) => {
          const row = visibleRows[virtualRow.index]
          if (!row) return null
          return renderRow(row, `${row.name}-${virtualRow.index}`)
        })}
        {bottomSpacer > 0 ? (
          <tr aria-hidden="true" className={cls(styles, 'food-trust-table__spacer')}>
            <td colSpan={2} style={{ height: `${bottomSpacer}px`, padding: 0, border: 0 }} />
          </tr>
        ) : null}
      </>
    )
  }

  return (
    <div className={cls(styles, 'food-trust-table')}>
      {headerFavorite?.name ? (
        <FoodTrustFavoriteCallout
          name={headerFavorite.name}
          points={headerFavorite.points}
          assetBaseUrl={assetBaseUrl}
          materialItemId={materialItemId}
          materialIcon={materialIcon}
        />
      ) : null}
      <ResizableHtmlTable
        tableId="pet-food-trust-points"
        className={joinClasses(cls(detailTableStyles, 'detail-entry-table__table'), cls(styles, 'food-trust-table__grid'))}
        columns={foodTrustTableSpecs()}
        layoutKey="food-trust-fill-v2"
        fillContainer
        stickyHeader={shouldVirtualize}
        bodyScrollRef={scrollRef}
        leadingSlot={
          <TableSearchField
            value={query}
            onChange={setQuery}
            placeholder={CATALOG_COPY.foodTrustSearchPlaceholder}
          />
        }
        renderHead={({ resizeHandleProps }) => (
          <tr>
            <ResizableHtmlTh className={cls(detailTableStyles, 'detail-entry-table__th')} resizeHandle={resizeHandleProps(0)}>
              <SortColumnHeader
                label={CATALOG_COPY.foodTrustColumnItem}
                sortKey="item"
                activeKey={sort.columnKey}
                direction={sort.direction}
                onSort={onSort}
              />
            </ResizableHtmlTh>
            <ResizableHtmlTh
              className={joinClasses(
                cls(detailTableStyles, 'detail-entry-table__th'),
                cls(detailTableStyles, 'detail-entry-table__th--align-right'),
                cls(styles, 'food-trust-table__points-header'),
              )}
              resizeHandle={resizeHandleProps(1)}
            >
              <SortColumnHeader
                label={CATALOG_COPY.foodTrustColumnPoints}
                sortKey="points"
                activeKey={sort.columnKey}
                direction={sort.direction}
                onSort={onSort}
              />
            </ResizableHtmlTh>
          </tr>
        )}
        renderBody={renderBodyRows}
      />
    </div>
  )
}