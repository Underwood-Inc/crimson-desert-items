import { AppHeader } from './components/AppHeader.tsx'
import { cls } from './cls.ts'
import styles from './App.module.scss'
import { DrillBar } from './components/DrillBar.tsx'
import { InstallButton } from './components/InstallButton.tsx'
import { StatusMessage } from './components/StatusMessage.tsx'
import { SummaryPanel } from './components/SummaryPanel.tsx'
import { CatalogCompare } from './containers/CatalogCompare.tsx'
import { CatalogCrafting } from './containers/CatalogCrafting.tsx'
import { CatalogDetail } from './containers/CatalogDetail.tsx'
import { CatalogFilters } from './containers/CatalogFilters.tsx'
import { CatalogGroups, slotImageKey } from './containers/CatalogGroups.tsx'
import { CatalogTable } from './containers/CatalogTable.tsx'
import { ItemDetailsPage } from './containers/ItemDetailsPage.tsx'
import {
  bestInSlotSuffix,
  CATALOG_COPY,
  catalogStats,
  showingCount,
} from '../molecules/catalog/catalogCopy.ts'
import { effectiveNavigationDrill } from '../molecules/catalog/catalogNavigationState.ts'
import { categoryLabel, slotGroupLabel } from '../molecules/catalog/categoryLabels.ts'
import { iconUrl } from '../molecules/catalog/publicAssets.ts'
import { useCatalogSession } from '../organisms/useCatalogSession.ts'
import { useMemo } from 'react'
import { buildAtFacets } from '../molecules/search/atSuggestions.ts'
import { SearchHighlightProvider } from './search/SearchHighlightContext.tsx'
import type { InstallPrompt } from '../sockets/InstallPrompt.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'
import type { RecentSearchStore } from '../sockets/RecentSearchStore.ts'
import { DetailTooltipHost } from './tooltip/DetailTooltipHost.tsx'
import { RichTooltipDetail } from './containers/RichTooltipDetail.tsx'
import { loadTooltipDetail } from '../recipes/loadTooltipDetail.ts'
import type { TooltipDetail } from '../atoms/tooltipTarget.ts'
import '../styles/index.scss'
import installButtonStyles from './components/InstallButton.module.scss'

interface AppProps {
  openCatalog: () => Promise<ItemCatalog>
  recentSearches: RecentSearchStore
  installPrompt: InstallPrompt
  assetBaseUrl: string
}

export default function App({ openCatalog, recentSearches, installPrompt, assetBaseUrl }: AppProps) {
  const session = useCatalogSession(openCatalog, installPrompt)
  const highlightFacets = useMemo(() => {
    const bootstrap = session.bootstrap
    if (!bootstrap) return []
    return buildAtFacets({
      categories: bootstrap.categories,
      subcategories: bootstrap.allSubcategories,
      metrics: bootstrap.metrics,
      rarities: bootstrap.rarities,
      tiers: bootstrap.tiers,
      characters: bootstrap.characters,
    })
  }, [session.bootstrap])

  if (session.error) {
    return <StatusMessage text={session.error} />
  }

  if (!session.bootstrap || !session.listing) {
    return <StatusMessage text={CATALOG_COPY.opening} />
  }

  const { bootstrap, listing, query, drill } = session
  const navigationDrill = effectiveNavigationDrill(query, drill)
  const { catalog, meta, metrics, categories, allSubcategories, rarities, tiers, characters } = bootstrap
  const { categoryImages, slotImages, itemTypeImages, metricScales } = bootstrap
  const showUsableOnTable =
    listing.listedItems.length > 0 &&
    listing.listedItems.every((item) => item.category === 'abyss_gear')
  const countText = showingCount(
    listing.visibleCount,
    meta.itemCount,
    query.bestInSlot && listing.selectedMetric
      ? bestInSlotSuffix(listing.selectedMetric.label, query.valueSource)
      : '',
  )

  const detailItem =
    session.detailItemId && bootstrap
      ? bootstrap.catalog.getItemDetail(session.detailItemId)
      : null
  const detailMissing = session.detailItemId != null && bootstrap != null && detailItem == null

  return (
    <SearchHighlightProvider
      search={query.search}
      facets={highlightFacets}
      nameFuzzyIndex={catalog.getNameWordFuzzyIndex()}
    >
    <DetailTooltipHost<TooltipDetail>
      loadingText={CATALOG_COPY.loadingDetail}
      pinLabel={CATALOG_COPY.pinTooltip}
      unpinLabel={CATALOG_COPY.unpinTooltip}
      dragLabel={CATALOG_COPY.dragTooltip}
      compareLabel={CATALOG_COPY.compareTooltip}
      exitCompareLabel={CATALOG_COPY.exitCompare}
      openDetailsLabel={CATALOG_COPY.openFullDetails}
      onOpenItemDetails={(id) => session.openDetailItem(id)}
      maxPins={
        import.meta.env.VITE_COMPARE_E2E_MAX_PINS
          ? Number(import.meta.env.VITE_COMPARE_E2E_MAX_PINS)
          : 3
      }
      pinLimitText={CATALOG_COPY.pinLimit}
      dismissPinnedWhen={session.craftingOpen}
      activeDetailItemId={session.detailItemId}
      canCompareDetail={(detail) => detail.presentation === 'catalog' && detail.item != null}
      loadDetail={(tooltipId) => loadTooltipDetail(catalog, tooltipId)}
      renderDetail={(detail, view) => {
        const richContext = {
          assetBaseUrl,
          scrapedVendorQuotes: detail.item ? catalog.getScrapedPriceQuotes(detail.item.id) : [],
          sellerReadableShops: catalog.getSellerReadableShops(),
          vendorShopAliases: catalog.getVendorShopAliases(),
        }
        if (detail.presentation !== 'catalog' || !detail.item) {
          return (
            <RichTooltipDetail
              presentation={detail.presentation}
              item={detail.item}
              currencyUnit={detail.currencyUnit}
              priceCopper={detail.priceCopper}
              categoryImageUrl={
                detail.item ? iconUrl(categoryImages[detail.item.category] ?? null, assetBaseUrl) : null
              }
              {...richContext}
            />
          )
        }
        return (
          <CatalogDetail
            item={detail.item}
            metricsByKey={session.metricsByKey}
            categoryImageUrl={iconUrl(categoryImages[detail.item.category] ?? null, assetBaseUrl)}
            refinementScrub={Boolean(view?.scrubbable)}
            materialIcon={(name) => catalog.iconForName(name)}
            materialItemId={(name) => catalog.itemIdForMaterialName(name)}
            assetBaseUrl={assetBaseUrl}
            scrapedVendorQuotes={catalog.getScrapedPriceQuotes(detail.item.id)}
            sellerReadableShops={catalog.getSellerReadableShops()}
            vendorShopAliases={catalog.getVendorShopAliases()}
          />
        )
      }}
      renderCompare={(details, close) => (
        <CatalogCompare
          open
          items={details.map((entry) => entry.item!).filter(Boolean)}
          activeId={details[0]?.item?.id ?? ''}
          metricsByKey={session.metricsByKey}
          categoryImages={categoryImages}
          metricScales={metricScales}
          materialIcon={(name) => catalog.iconForName(name)}
          materialItemId={(name) => catalog.itemIdForMaterialName(name)}
          assetBaseUrl={assetBaseUrl}
          scrapedVendorQuotesForItem={(itemId) => catalog.getScrapedPriceQuotes(itemId)}
          sellerReadableShops={catalog.getSellerReadableShops()}
          vendorShopAliases={catalog.getVendorShopAliases()}
          onClose={close}
        />
      )}
    >
      <div
        className={cls(
          styles,
          session.craftingOpen ? 'app-shell is-crafting' : 'app-shell',
          detailItem ? 'is-item-details' : null,
        )}
      >
        <AppHeader
          title={CATALOG_COPY.title}
          subtitle={CATALOG_COPY.subtitle}
          stats={catalogStats(meta.itemCount, metrics.length)}
          action={
            <>
              <button
                type="button"
                className={cls(installButtonStyles, session.craftingOpen ? 'install-button is-active' : 'install-button')}
                onClick={() => session.setCraftingOpen((open) => !open)}
              >
                {session.craftingOpen ? 'Back to catalog' : 'Crafting helper'}
              </button>
              {session.installAvailable ? (
                <InstallButton
                  label={CATALOG_COPY.installApp}
                  onClick={() => {
                    void installPrompt.prompt()
                  }}
                />
              ) : null}
            </>
          }
        />
        {detailMissing ? (
          <StatusMessage text={`${CATALOG_COPY.emptyHeading}: unknown item “${session.detailItemId}”.`} />
        ) : null}
        {detailItem ? (
          <ItemDetailsPage
            item={detailItem}
            metricsByKey={session.metricsByKey}
            categoryImages={categoryImages}
            assetBaseUrl={assetBaseUrl}
            scrapedVendorQuotes={catalog.getScrapedPriceQuotes(detailItem.id)}
            sellerReadableShops={catalog.getSellerReadableShops()}
            vendorShopAliases={catalog.getVendorShopAliases()}
            materialIcon={(name) => catalog.iconForName(name)}
            materialItemId={(name) => catalog.itemIdForMaterialName(name)}
            onBack={() => session.closeDetailItem()}
          />
        ) : null}
        {!session.craftingOpen && !detailItem ? (
          <CatalogFilters
            query={query}
            onSearchDebounced={session.applySearch}
            onSearchImmediate={(search) => session.updateQuery({ search })}
            searchSyncToken={session.searchSyncToken}
            categories={categories}
            subcategories={listing.subcategories}
            allSubcategories={allSubcategories}
            rarities={rarities}
            tiers={tiers}
            characters={characters}
            categoryImages={categoryImages}
            metrics={metrics}
            categoryMetricCounts={bootstrap.categoryMetricCounts}
            recentSearchStore={recentSearches}
            assetBaseUrl={assetBaseUrl}
            facetContext={session.facetContext}
            onChange={session.updateQuery}
          />
        ) : null}
        {session.craftingOpen && !detailItem ? (
          <CatalogCrafting
            catalog={catalog}
            committedSearch={query.search}
            assetBaseUrl={assetBaseUrl}
            categories={categories}
            allSubcategories={allSubcategories}
            metrics={metrics}
            rarities={rarities}
            tiers={tiers}
            characters={characters}
            recentSearchStore={recentSearches}
            onSearchDebounced={session.applySearch}
            onSearchImmediate={(search) => session.updateQuery({ search })}
            searchSyncToken={session.searchSyncToken}
          />
        ) : !detailItem ? (
          <>
        <SummaryPanel headline={listing.summaryHeadline} lines={listing.summaryLines} />
        {listing.level === 'items' ? (
          <>
            <DrillBar
              navLabel={CATALOG_COPY.groupNav}
              crumbs={[
                {
                  label: CATALOG_COPY.allCategories,
                  onClick: () => session.setDrill({ category: null, slot: null, itemType: null }),
                },
                ...(navigationDrill.category
                  ? [
                      {
                        label: categoryLabel(navigationDrill.category),
                        imageUrl: iconUrl(categoryImages[navigationDrill.category] ?? null, assetBaseUrl),
                        missingImageText: categoryImages[navigationDrill.category]
                          ? undefined
                          : CATALOG_COPY.noCategoryImage,
                        onClick: () =>
                          session.setDrill({
                            category: navigationDrill.category,
                            slot: null,
                            itemType: null,
                          }),
                      },
                    ]
                  : []),
                ...(navigationDrill.category && navigationDrill.slot !== null
                  ? [
                      {
                        label: slotGroupLabel(navigationDrill.slot || null),
                        imageUrl: iconUrl(
                          slotImages[slotImageKey(navigationDrill.category, navigationDrill.slot || null)] ??
                            null,
                          assetBaseUrl,
                        ),
                        missingImageText: slotImages[
                          slotImageKey(navigationDrill.category, navigationDrill.slot || null)
                        ]
                          ? undefined
                          : CATALOG_COPY.noCategoryImage,
                        onClick: () =>
                          session.setDrill({
                            category: navigationDrill.category,
                            slot: navigationDrill.slot,
                            itemType: null,
                          }),
                      },
                    ]
                  : []),
              ]}
            />
            <CatalogTable
              onOpenItem={session.openDetailItem}
              rows={listing.rows}
              metric={listing.selectedMetric}
              valueSource={query.valueSource}
              sortKey={query.sortKey}
              sortDirection={query.sortDirection}
              categoryImages={categoryImages}
              showAcquisition={
                listing.listedItems.length > 0 &&
                listing.listedItems.every((item) => item.petMountAcquisition != null)
              }
              showUsableOn={showUsableOnTable}
              onSort={session.sortBy}
              footerText={countText}
              hintText={CATALOG_COPY.hoverHint}
              search={query.search}
              onClearFilters={session.clearFilters}
              assetBaseUrl={assetBaseUrl}
            />
          </>
        ) : (
          <CatalogGroups
            level={listing.level}
            groups={listing.groups}
            drill={drill}
            categoryImages={categoryImages}
            slotImages={slotImages}
            itemTypeImages={itemTypeImages}
            onDrill={session.setDrill}
            footerText={countText}
            hintText={CATALOG_COPY.hoverHint}
            search={query.search}
            onClearFilters={session.clearFilters}
            assetBaseUrl={assetBaseUrl}
          />
        )}
          </>
        ) : null}
      </div>
    </DetailTooltipHost>
    </SearchHighlightProvider>
  )
}
