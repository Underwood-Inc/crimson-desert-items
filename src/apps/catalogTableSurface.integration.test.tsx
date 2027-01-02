/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { listCatalog } from '../recipes/listCatalog.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { CatalogTable } from '../views/containers/CatalogTable.tsx'
import { CatalogCompare } from '../views/containers/CatalogCompare.tsx'
import { DetailTooltipHost } from '../views/tooltip/DetailTooltipHost.tsx'
import { loadTooltipDetail } from '../recipes/loadTooltipDetail.ts'
import {
  catalogTableSortButton,
  ensureCatalogListViewport,
  firstCatalogItemRowTrigger,
  stubCatalogBrowserLayout,
  itemRowPinButton,
} from './catalogIntegrationHarness.tsx'
import type { ItemQuery } from '../atoms/catalogQuery.ts'

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: options.count }, (_, index) => ({
        index,
        key: index,
        start: index * 52,
        size: 52,
        lane: 0,
      })),
    getTotalSize: () => options.count * 52,
    measureElement: vi.fn(),
    scrollToIndex: vi.fn(),
  }),
}))

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

let bootstrap: ReturnType<typeof loadCatalog>

beforeAll(() => {
  stubCatalogBrowserLayout()
  bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))
})

function listFor(query: ItemQuery) {
  return listCatalog({
    catalog: bootstrap.catalog,
    query,
    drill: EMPTY_DRILL,
    metrics: bootstrap.metrics,
    meta: bootstrap.meta,
    categories: bootstrap.categories,
    allSubcategories: bootstrap.allSubcategories,
    rarities: bootstrap.rarities,
    tiers: bootstrap.tiers,
    characters: bootstrap.characters,
    categoryMetricCounts: bootstrap.categoryMetricCounts,
  })
}

function renderCatalogTable(
  listing: ReturnType<typeof listFor>,
  options: {
    showUsableOn?: boolean
    showAcquisition?: boolean
    search?: string
  } = {},
) {
  const onSort = vi.fn()
  const onClearFilters = vi.fn()
  const onOpenItem = vi.fn()
  const showUsableOn =
    options.showUsableOn ??
  (listing.listedItems.length > 0 && listing.listedItems.every((item) => item.category === 'abyss_gear'))
  const showAcquisition =
    options.showAcquisition ??
    (listing.listedItems.length > 0 &&
      listing.listedItems.every((item) => item.petMountAcquisition != null))

  render(
    <DetailTooltipHost
      loadingText={CATALOG_COPY.loadingDetail}
      pinLabel={CATALOG_COPY.pinTooltip}
      unpinLabel={CATALOG_COPY.unpinTooltip}
      dragLabel={CATALOG_COPY.dragTooltip}
      compareLabel={CATALOG_COPY.compareTooltip}
      exitCompareLabel={CATALOG_COPY.exitCompare}
      openDetailsLabel={CATALOG_COPY.openFullDetails}
      onOpenItemDetails={onOpenItem}
      loadDetail={(id) => loadTooltipDetail(bootstrap.catalog, id)}
      renderDetail={() => null}
    >
      <div style={{ height: 720, display: 'flex', flexDirection: 'column' }}>
        <CatalogTable
          rows={listing.rows}
          metric={listing.selectedMetric}
          valueSource="max"
          sortKey="name"
          sortDirection="asc"
          categoryImages={bootstrap.categoryImages}
          showAcquisition={showAcquisition}
          showUsableOn={showUsableOn}
          onSort={onSort}
          footerText="footer"
          hintText={CATALOG_COPY.hoverHint}
          search={options.search ?? ''}
          onClearFilters={onClearFilters}
          assetBaseUrl="/"
          onOpenItem={onOpenItem}
        />
      </div>
    </DetailTooltipHost>,
  )
  ensureCatalogListViewport()
  return { onSort, onClearFilters, onOpenItem }
}

afterEach(() => {
  cleanup()
})

describe('catalog table surfaces (integration)', () => {
  test('weapons slice renders virtual rows and handles name sort', async () => {
    const listing = listFor({ ...DEFAULT_QUERY, category: 'weapons' })
    expect(listing.rows.length).toBeGreaterThan(10)
    const { onSort } = renderCatalogTable({ ...listing, rows: listing.rows.slice(0, 24) })

    await waitFor(() => expect(firstCatalogItemRowTrigger()).toBeInTheDocument())
    const nameHeader = catalogTableSortButton('Name')
    await userEvent.setup().click(nameHeader)
    expect(onSort).toHaveBeenCalledWith('name')
  })

  test('abyss gear table shows usable-on column layout', async () => {
    const listing = listFor({
      ...DEFAULT_QUERY,
      category: 'abyss_gear',
      subcategory: '__no_slot__',
    })
    renderCatalogTable({ ...listing, rows: listing.rows.slice(0, 18) })
    expect(catalogTableSortButton(/^Usable on$/i)).toBeInTheDocument()
    await waitFor(() => expect(firstCatalogItemRowTrigger()).toBeInTheDocument())
  })

  test('mounts table shows acquisition columns and item rows', async () => {
    const listing = listFor({ ...DEFAULT_QUERY, category: 'mounts' })
    renderCatalogTable({ ...listing, rows: listing.rows.slice(0, 12) })
    expect(catalogTableSortButton(CATALOG_COPY.acquisitionStatus)).toBeInTheDocument()
    await waitFor(() => expect(firstCatalogItemRowTrigger()).toBeInTheDocument())
    expect(firstCatalogItemRowTrigger().textContent).toMatch(/Bear|buffalo|Mount/i)
  })

  test('best-in-slot group rows render in the weapons table', async () => {
    const listing = listFor({
      ...DEFAULT_QUERY,
      category: 'weapons',
      bestInSlot: true,
      metricKey: 'attack',
      groupBySlot: true,
    })
    const group = listing.rows.find((row) => row.kind === 'group')
    expect(group).toBeTruthy()
    renderCatalogTable({ ...listing, rows: listing.rows.slice(0, 30) })
    expect(screen.getAllByText(group!.label).length).toBeGreaterThan(0)
  })

  test('hover tooltip loads sqlite detail for first weapons row', async () => {
    const listing = listFor({ ...DEFAULT_QUERY, category: 'weapons' })
    renderCatalogTable({ ...listing, rows: listing.rows.slice(0, 8) })
    await waitFor(() => expect(firstCatalogItemRowTrigger()).toBeInTheDocument())
    fireEvent.mouseEnter(firstCatalogItemRowTrigger())
    await waitFor(() => expect(screen.getByRole('tooltip')).toBeInTheDocument(), { timeout: 20_000 })
    expect(screen.getByRole('button', { name: CATALOG_COPY.pinTooltip })).toBeInTheDocument()
  }, 30_000)

  test('empty catalog table renders empty state action', async () => {
    const listing = listFor({ ...DEFAULT_QUERY, category: 'weapons', search: 'zz-no-items-zz' })
    const { onClearFilters } = renderCatalogTable({ ...listing, rows: listing.rows }, { search: 'zz' })
    const clear = screen.getByRole('button', { name: CATALOG_COPY.clearFilters })
    await userEvent.setup().click(clear)
    expect(onClearFilters).toHaveBeenCalled()
  })

  test('pin buttons on sqlite rows open pinned tooltip panels', async () => {
    const listing = listFor({ ...DEFAULT_QUERY, category: 'weapons' })
    renderCatalogTable({ ...listing, rows: listing.rows.slice(0, 12) })
    await waitFor(() => expect(firstCatalogItemRowTrigger()).toBeInTheDocument())
    const row = firstCatalogItemRowTrigger()
    await userEvent.setup().click(itemRowPinButton(row))
    await waitFor(
      () => expect(screen.getByRole('button', { name: CATALOG_COPY.unpinTooltip })).toBeInTheDocument(),
      { timeout: 20_000 },
    )
  }, 30_000)

  test('catalog compare dialog renders radar for two mounts', () => {
    const bear = bootstrap.catalog.getItemDetail('mount-bear')
    const buffalo = bootstrap.catalog.getItemDetail('mount-buffalo')
    expect(bear).not.toBeNull()
    expect(buffalo).not.toBeNull()
  render(
      <CatalogCompare
        open
        items={[bear!, buffalo!]}
        activeId={bear!.id}
        metricsByKey={new Map(bootstrap.metrics.map((metric) => [metric.key, metric]))}
        categoryImages={bootstrap.categoryImages}
        metricScales={bootstrap.metricScales}
        assetBaseUrl="/"
        onClose={() => undefined}
      />,
    )
    expect(screen.getByRole('dialog', { name: CATALOG_COPY.compareTitle })).toBeInTheDocument()
    expect(screen.getByText(CATALOG_COPY.radarTitle)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: CATALOG_COPY.compareDiff }))
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: CATALOG_COPY.compareCards })).toBeInTheDocument()
  })
})