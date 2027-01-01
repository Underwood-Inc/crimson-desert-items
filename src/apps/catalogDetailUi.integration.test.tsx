/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { iconUrl } from '../molecules/catalog/publicAssets.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { CatalogDetail } from '../views/containers/CatalogDetail.tsx'
import { ItemDetailsPage } from '../views/containers/ItemDetailsPage.tsx'
import { RichTooltipDetail } from '../views/containers/RichTooltipDetail.tsx'
import { loadTooltipDetail } from '../recipes/loadTooltipDetail.ts'
import { DetailTooltipHost } from '../views/tooltip/DetailTooltipHost.tsx'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { stubCatalogBrowserLayout } from './catalogIntegrationHarness.tsx'

const dbPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../public/data/crimson-desert-items.sqlite',
)

let bootstrap: ReturnType<typeof loadCatalog>
let metricsByKey: Map<string, (typeof bootstrap.metrics)[number]>

function renderCatalogDetail(itemId: string, extra?: { refinementScrub?: boolean }) {
  const item = bootstrap.catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  return render(
    <CatalogDetail
      item={item}
      metricsByKey={metricsByKey}
      categoryImageUrl={iconUrl(bootstrap.categoryImages[item.category] ?? null, '/')}
      refinementScrub={extra?.refinementScrub ?? false}
      materialIcon={(name) => bootstrap.catalog.iconForName(name)}
      materialItemId={(name) => bootstrap.catalog.itemIdForMaterialName(name)}
      assetBaseUrl="/"
      scrapedVendorQuotes={bootstrap.catalog.getScrapedPriceQuotes(item.id)}
      sellerReadableShops={bootstrap.catalog.getSellerReadableShops()}
      vendorShopAliases={bootstrap.catalog.getVendorShopAliases()}
    />,
  )
}

beforeAll(() => {
  stubCatalogBrowserLayout()
  bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))
  metricsByKey = new Map(bootstrap.metrics.map((metric) => [metric.key, metric]))
})

afterEach(() => {
  cleanup()
})

describe('catalog detail UI (integration)', () => {
  test('renders dispatch operations section for camp dispatch items', () => {
    renderCatalogDetail('atag-boots-mk-ii')
    expect(screen.getAllByText(/dispatch operations/i).length).toBeGreaterThan(0)
  })

  test('refinement scrub slider updates readout for weapon with refinement table', async () => {
    const user = userEvent.setup()
    renderCatalogDetail('absolute-justice-greatsword', { refinementScrub: true })
    const slider = screen.getByRole('slider')
    expect(slider).toBeInTheDocument()
    await user.click(slider)
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(slider).toHaveAttribute('aria-valuenow')
  })

  test('item details page renders mount acquisition columns', () => {
    const item = bootstrap.catalog.getItemDetail('mount-bear')
    expect(item).not.toBeNull()
    render(
      <DetailTooltipHost
        loadDetail={(id) => loadTooltipDetail(bootstrap.catalog, id)}
        renderDetail={() => null}
        loadingText={CATALOG_COPY.loadingDetail}
        pinLabel={CATALOG_COPY.pinTooltip}
        unpinLabel={CATALOG_COPY.unpinTooltip}
        dragLabel={CATALOG_COPY.dragTooltip}
        compareLabel={CATALOG_COPY.compareTooltip}
        exitCompareLabel={CATALOG_COPY.exitCompare}
      >
        <ItemDetailsPage
          item={item!}
          metricsByKey={metricsByKey}
          categoryImages={bootstrap.categoryImages}
          assetBaseUrl="/"
          scrapedVendorQuotes={bootstrap.catalog.getScrapedPriceQuotes('mount-bear')}
          sellerReadableShops={bootstrap.catalog.getSellerReadableShops()}
          vendorShopAliases={bootstrap.catalog.getVendorShopAliases()}
          materialIcon={(name) => bootstrap.catalog.iconForName(name)}
          materialItemId={(name) => bootstrap.catalog.itemIdForMaterialName(name)}
          onBack={() => undefined}
        />
      </DetailTooltipHost>,
    )
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Back to catalog/i })).toBeInTheDocument()
  })

  test('rich tooltip detail covers currency-only presentation', () => {
    const detail = loadTooltipDetail(bootstrap.catalog, 'cur:copper')
    expect(detail).not.toBeNull()
    const { container } = render(
      <RichTooltipDetail
        presentation={detail!.presentation}
        item={detail!.item}
        currencyUnit={detail!.currencyUnit}
        priceCopper={detail!.priceCopper}
        categoryImageUrl={null}
        assetBaseUrl="/"
        scrapedVendorQuotes={[]}
        sellerReadableShops={bootstrap.catalog.getSellerReadableShops()}
        vendorShopAliases={bootstrap.catalog.getVendorShopAliases()}
      />,
    )
    expect(container.textContent?.toLowerCase()).toContain('copper')
  })

  test('samples diverse categories through CatalogDetail without throwing', () => {
    const picks = new Set<string>()
    for (const category of bootstrap.categories) {
      const row = bootstrap.catalog.queryList({ ...DEFAULT_QUERY, category })[0]
      if (row) picks.add(row.id)
    }
    picks.add('sorcerers-staff')
    picks.add('bread')
    picks.add('mount-buffalo')
    let rendered = 0
    for (const id of picks) {
      const { unmount } = renderCatalogDetail(id)
      expect(screen.getAllByRole('heading').length).toBeGreaterThan(0)
      unmount()
      rendered += 1
    }
    expect(rendered).toBeGreaterThan(5)
  }, 120_000)
})