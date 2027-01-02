/** @vitest-environment jsdom */
import { render } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { ListRow } from '../atoms/catalogList.ts'
import type { SortableTableProps, VirtualCatalogRow } from '../views/components/SortableTable.tsx'

const sortableTableSpy = vi.fn((_props: SortableTableProps<VirtualCatalogRow>) => null)

vi.mock('../views/tooltip/DetailTooltipHost.tsx', () => ({
  useDetailTooltip: () => ({
    activeId: null,
    pinnedIds: [],
    showFromPointer: vi.fn(),
    hideFromPointer: vi.fn(),
    showFromFocus: vi.fn(),
    hideFromFocus: vi.fn(),
    togglePinned: vi.fn(),
    openItemDetails: null,
  }),
}))

vi.mock('../views/hooks/useMediaQuery.ts', () => ({
  useMediaQuery: () => false,
}))

vi.mock('../views/components/SortableTable.tsx', () => ({
  SortableTable: (props: SortableTableProps<VirtualCatalogRow>) => {
    sortableTableSpy(props)
    return null
  },
}))

import { CatalogTable } from '../views/containers/CatalogTable.tsx'

describe('catalog virtual row rendering', () => {
  test('does not pre-create React elements for every list row before virtualization', () => {
    sortableTableSpy.mockClear()
    const rows: ListRow[] = Array.from({ length: 5000 }, (_, index) => ({
      kind: 'item',
      id: `item-${index}`,
      item: {
        id: `item-${index}`,
        name: `Item ${index}`,
        category: 'weapons',
        subcategory: null,
        rarity: null,
        tier: null,
        icon: null,
        usableBy: [],
        usableOn: null,
        isDlc: false,
        isQuestReward: false,
        metricBase: null,
        metricMax: null,
        metrics: {},
        categoryLabel: 'Weapons',
        slotLabel: 'Sword',
        itemTypeLabel: 'T1',
        petMountAcquisition: null,
      },
      rank: index + 1,
    }))

    render(
      <CatalogTable
        onOpenItem={() => {}}
        rows={rows}
        metric={undefined}
        valueSource="max"
        sortKey="name"
        sortDirection="asc"
        categoryImages={{}}
        showAcquisition={false}
        showUsableOn={false}
        onSort={() => {}}
        footerText="footer"
        hintText="hint"
        search="s"
        onClearFilters={() => {}}
        assetBaseUrl="/"
      />,
    )

    expect(sortableTableSpy).toHaveBeenCalledTimes(1)
    const props = sortableTableSpy.mock.calls[0]![0]!
    expect(props.rows).toHaveLength(5000)
    expect(props.renderItemRow).toEqual(expect.any(Function))
    expect(props.rows.every((row) => !('content' in row))).toBe(true)
    expect(props.rows[0]).toMatchObject({ kind: 'item', id: 'item-0' })
  })
})