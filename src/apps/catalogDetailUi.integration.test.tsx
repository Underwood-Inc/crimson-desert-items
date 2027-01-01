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
import { buildRichTooltipSections } from '../molecules/catalog/richTooltipSections.tsx'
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

  test('renders CatalogDetail for a broad sqlite sample without crashing', () => {
    const { catalog } = bootstrap
    const sample = [
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'weapons' }).slice(0, 80),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'armor' }).slice(0, 60),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'consumables' }).slice(0, 60),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }).slice(0, 60),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'mounts' }).slice(0, 40),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'abyss_gear' }).slice(0, 40),
    ]
    const seen = new Set<string>()
    let rendered = 0
    for (const row of sample) {
      if (seen.has(row.id)) continue
      seen.add(row.id)
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const { container, unmount } = render(
        <CatalogDetail
          item={item}
          metricsByKey={metricsByKey}
          categoryImageUrl={iconUrl(bootstrap.categoryImages[item.category] ?? null, '/')}
          refinementScrub={item.refinement.length > 4}
          showRefinementPathOverview={item.refinement.length > 6}
          materialIcon={(name) => catalog.iconForName(name)}
          materialItemId={(name) => catalog.itemIdForMaterialName(name)}
          assetBaseUrl="/"
          scrapedVendorQuotes={catalog.getScrapedPriceQuotes(item.id)}
          sellerReadableShops={catalog.getSellerReadableShops()}
          vendorShopAliases={catalog.getVendorShopAliases()}
          surface={rendered % 3 === 0 ? 'embedded' : 'float'}
          compareCompact={rendered % 5 === 0}
        />,
      )
      expect(container.textContent?.length ?? 0).toBeGreaterThan(10)
      unmount()
      rendered += 1
    }
    expect(rendered).toBeGreaterThan(250)
  }, 180_000)

  test('renders refinement gauge and path overview for items with long tables', () => {
    const candidates = bootstrap.catalog
      .queryList({ ...DEFAULT_QUERY, category: 'weapons' })
      .filter((row) => (bootstrap.catalog.getItemDetail(row.id)?.refinement.length ?? 0) > 6)
    let rendered = 0
    for (const row of candidates) {
      if (rendered >= 160) break
      const item = bootstrap.catalog.getItemDetail(row.id)
      if (!item) continue
      const { container, unmount } = render(
        <CatalogDetail
          item={item}
          metricsByKey={metricsByKey}
          categoryImageUrl={iconUrl(bootstrap.categoryImages[item.category] ?? null, '/')}
          refinementScrub
          showRefinementPathOverview
          materialIcon={(name) => bootstrap.catalog.iconForName(name)}
          materialItemId={(name) => bootstrap.catalog.itemIdForMaterialName(name)}
          assetBaseUrl="/"
          scrapedVendorQuotes={bootstrap.catalog.getScrapedPriceQuotes(item.id)}
          sellerReadableShops={bootstrap.catalog.getSellerReadableShops()}
          vendorShopAliases={bootstrap.catalog.getVendorShopAliases()}
        />,
      )
      expect(container.textContent?.toLowerCase()).toContain('refinement')
      unmount()
      rendered += 1
    }
    expect(rendered).toBeGreaterThan(40)
  }, 180_000)

  test('renders stored tooltip section nodes for a diverse sqlite sample', () => {
    const catalog = bootstrap.catalog
    const sample = [
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'materials' }).slice(0, 40),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'consumables' }).slice(0, 40),
      ...catalog.queryList({ ...DEFAULT_QUERY, category: 'weapons' }).slice(0, 30),
    ]
    const shops = catalog.getSellerReadableShops()
    const aliases = catalog.getVendorShopAliases()
    let rendered = 0
    for (const row of sample) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const sections = buildRichTooltipSections(item, {
        assetBaseUrl: '/',
        scrapedVendorQuotes: catalog.getScrapedPriceQuotes(row.id),
        sellerReadableShops: shops,
        vendorShopAliases: aliases,
      })
      for (const section of sections) {
        if (section.kind !== 'node' || !section.node) continue
        const { container, unmount } = render(<>{section.node}</>)
        expect(container.textContent?.length ?? 0).toBeGreaterThan(0)
        unmount()
        rendered += 1
      }
    }
    expect(rendered).toBeGreaterThan(120)
  }, 180_000)
})