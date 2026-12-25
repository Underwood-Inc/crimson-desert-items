import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import type {
  AlternativeCostLine,
  CraftProfitRow,
  MaterialCostLine,
} from '../../molecules/catalog/craftingCost.ts'
import type { ScrapedPriceQuote, VendorPriceQuote } from '../../atoms/craftingCatalog.ts'
import { formatUnstatedPrice } from '../../molecules/catalog/currency.ts'
import {
  materialLineCostLabel,
  materialSellMatchesListed,
} from '../../molecules/catalog/materialQuotePresentation.ts'
import { storedVendorQuotesBesideScraped } from '../../molecules/catalog/filterRedundantVendorQuotes.ts'
import { labeledSellQuotes } from '../../molecules/catalog/sellQuotePresentation.ts'
import { scrapedQuotePlaceLabel } from '../../molecules/catalog/scrapedQuotePresentation.ts'
import { IconImage } from './IconImage.tsx'
import { InfoTip } from './InfoTip.tsx'
import { ResizableTableHeaderCell } from './ResizableTableHeaderCell.tsx'
import { SortColumnHeader } from './SortColumnHeader.tsx'
import {
  CRAFT_LIST_GRID_GAP_PX,
  CRAFT_LIST_PADDING_X_PX,
  craftProfitLayoutKey,
  craftProfitTableSpecs,
} from '../../molecules/ui/tableColumnPresets.ts'
import { useResizableColumns } from '../hooks/useResizableColumns.ts'
import { MaterialTooltipTrigger } from './MaterialTooltipTrigger.tsx'
import { Price, PriceCopy } from './Price.tsx'

export interface CraftingHelperProps {
  summaryShort: string
  summaryText: string
  filter: 'all' | 'complete' | 'incomplete'
  sortDirection: 'asc' | 'desc'
  rows: CraftProfitRow[]
  selectedId: string | null
  onFilter: (filter: 'all' | 'complete' | 'incomplete') => void
  onSortProfit: () => void
  onSelect: (itemId: string) => void
  itemImageUrl: (icon: string | null) => string | null
  materialImageUrl: (name: string) => string | null
  materialItemId: (name: string) => string | null
  assetBaseUrl: string
}

function CraftIcon({ src, lazy = true }: { src: string | null; lazy?: boolean }) {
  if (!src) {
    return <span className="icon-fallback craft-icon" aria-hidden="true" />
  }
  return (
    <IconImage
      className="craft-icon"
      src={src}
      loading={lazy ? 'lazy' : 'eager'}
      fallback={<span className="icon-fallback craft-icon" aria-hidden="true" />}
    />
  )
}

function StoredVendorPairs({ quotes }: { quotes: VendorPriceQuote[] }) {
  if (quotes.length === 0) return <span className="craft-fact">Stored vendor price unknown</span>
  return (
    <ul className="craft-vendor-pairs">
      {quotes.map((quote, index) => (
        <li key={`${quote.label}-${quote.text}-${index}`}>
          <span>{quote.label}</span>
          <span className="figure">{formatUnstatedPrice(quote.text)}</span>
        </li>
      ))}
    </ul>
  )
}

function VendorPriceAccordion({
  label,
  vendorCount,
  children,
}: {
  label: string
  vendorCount: number
  children: ReactNode
}) {
  return (
    <details className="craft-vendor-prices">
      <summary>
        <span className="craft-vendor-prices-label">{label}</span>
        {vendorCount > 0 ? (
          <span className="craft-vendor-prices-count" aria-hidden="true">
            {' '}
            ({vendorCount})
          </span>
        ) : null}
      </summary>
      <div className="craft-vendor-prices-panel">{children}</div>
    </details>
  )
}

function CopperVendorPairs({ quotes, assetBaseUrl }: { quotes: ScrapedPriceQuote[]; assetBaseUrl: string }) {
  if (quotes.length === 0) {
    return (
      <span className="craft-fact">
        <PriceCopy text="Copper vendor price unknown" assetBaseUrl={assetBaseUrl} />
      </span>
    )
  }
  return (
    <ul className="craft-vendor-pairs">
      {quotes.map((quote, index) => {
        const place = scrapedQuotePlaceLabel(quote) ?? quote.label
        const copper = quote.currency === 'silver' ? quote.value * 100 : quote.value
        return (
          <li className="craft-vendor-pair-row" key={`${quote.label}-${quote.text}-${quote.currency}-${index}`}>
            <span className="craft-vendor-name">{place}</span>
            <span className="craft-vendor-amount">
              <Price assetBaseUrl={assetBaseUrl} copper={copper} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function CraftPriceKindRow({
  row,
}: {
  row: {
    key: string
    label: string
    node: ReactNode
    accordion?: boolean
    vendorCount?: number
  }
}) {
  if (row.accordion) {
    return (
      <div className="craft-price-kind-row craft-price-kind-row-vendor">
        <VendorPriceAccordion label={row.label} vendorCount={row.vendorCount ?? 0}>
          {row.node}
        </VendorPriceAccordion>
      </div>
    )
  }
  return (
    <div className="craft-price-kind-row">
      <dt>{row.label}</dt>
      <dd>{row.node}</dd>
    </div>
  )
}

function ItemPriceReferenceLines({
  selected,
  assetBaseUrl,
}: {
  selected: CraftProfitRow
  assetBaseUrl: string
}) {
  const rows: Array<{
    key: string
    label: string
    node: ReactNode
    accordion?: boolean
    vendorCount?: number
  }> = []

  if (selected.copperVendorQuotes.length > 0) {
    rows.push({
      key: 'vendor-copper',
      label: 'Vendor prices',
      accordion: true,
      vendorCount: selected.copperVendorQuotes.length,
      node: <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={selected.copperVendorQuotes} />,
    })
  }

  const storedVendorQuotes = storedVendorQuotesBesideScraped(
    selected.vendorQuotes,
    selected.scrapedQuotes ?? [],
  )
  if (storedVendorQuotes.length > 0) {
    rows.push({
      key: 'vendor-stored',
      label: 'Stored vendor prices',
      accordion: true,
      vendorCount: storedVendorQuotes.length,
      node: <StoredVendorPairs quotes={storedVendorQuotes} />,
    })
  }

  if (selected.silverBase != null) {
    rows.push({
      key: 'silver-metric',
      label: 'Silver Price stat (base → max refinement)',
      node: (
        <>
          <Price assetBaseUrl={assetBaseUrl} copper={selected.silverBase ?? null} />
          {' → '}
          <Price assetBaseUrl={assetBaseUrl} copper={selected.silverMax ?? selected.silverBase ?? null} />
        </>
      ),
    })
  }

  if (rows.length === 0) return null

  return (
    <dl className="craft-price-kinds craft-price-kinds-item">
      {rows.map((row) => (
        <CraftPriceKindRow row={row} key={row.key} />
      ))}
    </dl>
  )
}

function MaterialPriceKindLines({ line, assetBaseUrl }: { line: MaterialCostLine; assetBaseUrl: string }) {
  const rows: Array<{
    key: string
    label: string
    node: ReactNode
    accordion?: boolean
    vendorCount?: number
  }> = []
  if (line.craftable && line.craftUnit != null) {
    rows.push({
      key: 'craft',
      label: 'Material cost (craft total)',
      node: <Price assetBaseUrl={assetBaseUrl} copper={line.craftUnit} />,
    })
  }

  const copperValues = [...new Set(line.copperVendorQuotes.map((quote) => quote.value))]
  if (copperValues.length === 1 && line.copperVendorUnit != null) {
    rows.push({
      key: 'vendor-buy',
      label: 'Buy from vendor (material)',
      node: <Price assetBaseUrl={assetBaseUrl} copper={line.copperVendorUnit} />,
    })
  } else if (copperValues.length > 1) {
    rows.push({
      key: 'vendor-buys',
      label: 'Vendor prices',
      accordion: true,
      vendorCount: line.copperVendorQuotes.length,
      node: <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={line.copperVendorQuotes} />,
    })
  }

  if (rows.length === 0) return null

  return (
    <dl className="craft-price-kinds">
      {rows.map((row) => (
        <CraftPriceKindRow row={row} key={row.key} />
      ))}
    </dl>
  )
}

function MaterialRow({
  line,
  materialImageUrl,
  materialItemId,
  depth,
  assetBaseUrl,
}: {
  line: MaterialCostLine
  materialImageUrl: (name: string) => string | null
  materialItemId: (name: string) => string | null
  depth: number
  assetBaseUrl: string
}) {
  const costBasisLabel = materialLineCostLabel(line)

  return (
    <div className="craft-material" style={{ marginLeft: depth * 14 }}>
      <div className="craft-material-main">
        <CraftIcon src={materialImageUrl(line.name)} />
        <span className="craft-qty">{line.quantityText}</span>
        <MaterialTooltipTrigger name={line.name} materialItemId={materialItemId} className="craft-name">
          {line.name}
        </MaterialTooltipTrigger>
        <span className="craft-line-cost">
          {line.lineCost == null ? (
            <span className="craft-fact-label">{costBasisLabel}</span>
          ) : (
            <>
              <span className="craft-fact-label">{costBasisLabel}</span>
              <Price assetBaseUrl={assetBaseUrl} copper={line.lineCost} />
            </>
          )}
        </span>
      </div>
      <MaterialPriceKindLines line={line} assetBaseUrl={assetBaseUrl} />
      {line.lineCost == null &&
      line.copperVendorUnit == null &&
      line.listedQuotes.length > 0 &&
      line.vendorQuotes.length === 0 &&
      !materialSellMatchesListed(line) ? (
        <p className="craft-note craft-note-tight">
          Craft cost stays unknown: only a listed price is known, not a named vendor purchase.
        </p>
      ) : null}
      {line.nested && line.craftable ? (
        <details className="craft-nested">
          <summary>Crafting recipe for {line.name}</summary>
          <RecipeCost
            detail={line.nested}
            materialImageUrl={materialImageUrl}
            materialItemId={materialItemId}
            depth={depth + 1}
            assetBaseUrl={assetBaseUrl}
          />
        </details>
      ) : null}
    </div>
  )
}

function GroupBlock({
  group,
  depth,
  materialItemId,
  assetBaseUrl,
}: {
  group: AlternativeCostLine
  depth: number
  materialItemId: (name: string) => string | null
  assetBaseUrl: string
}) {
  return (
    <div className="craft-group" style={{ marginLeft: depth * 14 }}>
      <p className="craft-group-lead">
        Any <strong>{group.quantityText}</strong> of:
      </p>
      <ul className="craft-alt-list">
        {group.options.map((option) => {
          const priced = option.copperVendorUnit != null || option.unitCost != null
          return (
            <li key={option.name}>
              <MaterialTooltipTrigger
                name={option.name}
                materialItemId={materialItemId}
                className="craft-alt-name"
              >
                {option.name}
              </MaterialTooltipTrigger>
              {priced ? (
                <span className="craft-alt-price">
                  {option.copperVendorUnit != null ? (
                    <>
                      <span className="craft-fact-label">Vendor</span>{' '}
                      <Price assetBaseUrl={assetBaseUrl} copper={option.copperVendorUnit} />
                    </>
                  ) : option.unitCost != null ? (
                    <>
                      <span className="craft-fact-label">Craft</span>{' '}
                      <Price assetBaseUrl={assetBaseUrl} copper={option.unitCost} />
                    </>
                  ) : null}
                </span>
              ) : (
                <span className="craft-alt-missing">No vendor or craft price</span>
              )}
            </li>
          )
        })}
      </ul>
      {group.lineCost != null ? (
        <p className="craft-line-cost craft-group-total">
          <span className="craft-fact-label">Material line cost (vendor)</span>{' '}
          <Price assetBaseUrl={assetBaseUrl} copper={group.lineCost} />
        </p>
      ) : null}
    </div>
  )
}

function RecipeCost({
  detail,
  materialImageUrl,
  materialItemId,
  depth,
  assetBaseUrl,
}: {
  detail: NonNullable<CraftProfitRow['detail']>
  materialImageUrl: (name: string) => string | null
  materialItemId: (name: string) => string | null
  depth: number
  assetBaseUrl: string
}) {
  return (
    <div className="craft-recipe">
      {detail.materials.map((line) => (
        <MaterialRow
          key={`${line.name}-${line.quantityText}`}
          line={line}
          materialImageUrl={materialImageUrl}
          materialItemId={materialItemId}
          depth={depth}
          assetBaseUrl={assetBaseUrl}
        />
      ))}
      {detail.groups.map((group) => (
        <GroupBlock
          key={`${group.groupName}-${group.quantityText}`}
          group={group}
          depth={depth}
          materialItemId={materialItemId}
          assetBaseUrl={assetBaseUrl}
        />
      ))}
      {detail.note === 'Recipe loop' ? <p className="craft-note">Recipe loop</p> : null}
    </div>
  )
}

function sellDisplay(row: CraftProfitRow, assetBaseUrl: string): ReactNode {
  if (row.cannotSell) return 'Cannot sell'
  if (row.sellCopper != null) return <Price assetBaseUrl={assetBaseUrl} copper={row.sellCopper} />
  if (row.sellValue != null) {
    return <Price assetBaseUrl={assetBaseUrl} copper={row.sellPriceText ?? row.sellValue} />
  }
  return 'Unknown'
}

const CRAFT_LIST_ROW_ESTIMATE_PX = 44

export function CraftingHelper({
  summaryShort,
  summaryText,
  filter,
  sortDirection,
  rows,
  selectedId,
  onFilter,
  onSortProfit,
  onSelect,
  itemImageUrl,
  materialImageUrl,
  materialItemId,
  assetBaseUrl,
}: CraftingHelperProps) {
  const selected = rows.find((row) => row.itemId === selectedId) ?? rows[0] ?? null
  const stackedLayout = useMediaQuery('(max-width: 1100px)')
  const narrowCraftList = stackedLayout
  const craftResizeSpecs = craftProfitTableSpecs(narrowCraftList)
  const craftLayoutKey = craftProfitLayoutKey(narrowCraftList)
  const {
    gridTemplateColumns: craftGridTemplateColumns,
    tableMinWidthPx: craftTableMinWidthPx,
    resizeHandleProps: craftResizeHandleProps,
  } = useResizableColumns({
    tableId: 'craft-profit-list',
    layoutKey: craftLayoutKey,
    columns: craftResizeSpecs,
    gapPx: CRAFT_LIST_GRID_GAP_PX,
    horizontalPaddingPx: CRAFT_LIST_PADDING_X_PX,
  })
  const craftListStyle = {
    '--resizable-grid-columns': craftGridTemplateColumns,
    '--resizable-table-min-width': `${craftTableMinWidthPx}px`,
  } as CSSProperties
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>('list')
  const listScrollRef = useRef<HTMLDivElement>(null)
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => CRAFT_LIST_ROW_ESTIMATE_PX,
    overscan: 12,
    measureElement: (element) => element.getBoundingClientRect().height,
  })

  useEffect(() => {
    if (!stackedLayout) setMobilePane('list')
  }, [stackedLayout])

  useLayoutEffect(() => {
    rowVirtualizer.measure()
  }, [rows, sortDirection, filter, stackedLayout, mobilePane, rowVirtualizer])

  const handleSelect = (itemId: string) => {
    onSelect(itemId)
    if (stackedLayout) setMobilePane('detail')
  }

  const layoutClass = stackedLayout
    ? mobilePane === 'list'
      ? 'craft-layout is-pane-list'
      : 'craft-layout is-pane-detail'
    : 'craft-layout'

  return (
    <section className="craft-helper">
      <div className="craft-helper-head">
        <div className="craft-helper-top">
          <h2 className="craft-helper-title">Crafting helper</h2>
          {stackedLayout ? (
            <div className="craft-pane-tabs" role="tablist" aria-label="Crafting helper view">
              <button
                type="button"
                role="tab"
                aria-selected={mobilePane === 'list'}
                className={mobilePane === 'list' ? 'is-active' : undefined}
                onClick={() => setMobilePane('list')}
              >
                {CATALOG_COPY.craftingPaneRecipes}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePane === 'detail'}
                className={mobilePane === 'detail' ? 'is-active' : undefined}
                onClick={() => setMobilePane('detail')}
                disabled={!selected}
              >
                {CATALOG_COPY.craftingPaneDetails}
              </button>
            </div>
          ) : null}
          <div className="craft-controls">
            <button type="button" className={filter === 'all' ? 'is-active' : undefined} onClick={() => onFilter('all')}>
              All craftable
            </button>
            <button
              type="button"
              className={filter === 'complete' ? 'is-active' : undefined}
              onClick={() => onFilter('complete')}
            >
              Complete profit
            </button>
            <button
              type="button"
              className={filter === 'incomplete' ? 'is-active' : undefined}
              onClick={() => onFilter('incomplete')}
            >
              Incomplete
            </button>
          </div>
        </div>
        <details className="craft-stats">
          <summary>{summaryShort}</summary>
          <p className="craft-summary">
            <PriceCopy text={summaryText} assetBaseUrl={assetBaseUrl} />
          </p>
        </details>
        <details className="craft-price-rules">
          <summary>Price rules</summary>
          <dl>
            <div>
              <dt>Material cost</dt>
              <dd>
                <PriceCopy text="Lowest vendor price published in copper or silver" assetBaseUrl={assetBaseUrl} />
              </dd>
            </div>
            <div>
              <dt>Craftable material</dt>
              <dd>
                <PriceCopy text="Lower of copper vendor price and craft cost" assetBaseUrl={assetBaseUrl} />
              </dd>
            </div>
            <div>
              <dt>Sale value</dt>
              <dd>
                <PriceCopy
                  text="The sell price used for profit, shown once in copper or silver when the currency is known"
                  assetBaseUrl={assetBaseUrl}
                />
              </dd>
            </div>
            <div>
              <dt>Buy and vendor prices</dt>
              <dd>
                <PriceCopy
                  text="Shown with currency when that amount is already known as copper or silver; otherwise shown as published without conversion"
                  assetBaseUrl={assetBaseUrl}
                />
              </dd>
            </div>
            <div>
              <dt>Vendor price</dt>
              <dd>Purchase price, not used as sale value</dd>
            </div>
            <div>
              <dt>
                <PriceCopy text="Silver Price" assetBaseUrl={assetBaseUrl} />
              </dt>
              <dd>Shown, not used as cost or sale value</dd>
            </div>
            <div>
              <dt>Conversion</dt>
              <dd>
                <PriceCopy text="100 copper = 1 silver, used only when the published currency is stated" assetBaseUrl={assetBaseUrl} />
              </dd>
            </div>
            <div>
              <dt>Missing price</dt>
              <dd>Unknown, not treated as zero</dd>
            </div>
          </dl>
        </details>
      </div>
      <div className={layoutClass}>
        <div className="craft-list is-resizable-columns" style={craftListStyle}>
          <div className="craft-list-head">
            <ResizableTableHeaderCell resizeHandle={craftResizeHandleProps(0)}>
              <span>Item</span>
            </ResizableTableHeaderCell>
            <ResizableTableHeaderCell resizeHandle={craftResizeHandleProps(1)}>
              <span>Sell price</span>
            </ResizableTableHeaderCell>
            <ResizableTableHeaderCell resizeHandle={craftResizeHandleProps(2)}>
              <span>Material cost</span>
            </ResizableTableHeaderCell>
            <ResizableTableHeaderCell resizeHandle={craftResizeHandleProps(3)}>
              <SortColumnHeader
                label="Profit"
                sortKey="profit"
                activeKey="profit"
                direction={sortDirection}
                onSort={() => onSortProfit()}
              />
            </ResizableTableHeaderCell>
          </div>
          <div ref={listScrollRef} className="craft-list-scroll" role="list">
            {rows.length === 0 ? (
              <p className="craft-list-empty">No craftable items match this filter.</p>
            ) : (
              <div
                className="craft-list-virtual-body"
                style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const row = rows[virtualRow.index]
                  if (!row) return null
                  return (
                    <button
                      type="button"
                      role="listitem"
                      key={row.itemId}
                      data-index={virtualRow.index}
                      ref={rowVirtualizer.measureElement}
                      className={row.itemId === selected?.itemId ? 'craft-row is-selected' : 'craft-row'}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      onClick={() => handleSelect(row.itemId)}
                    >
                      <span className="craft-row-item">
                        <CraftIcon src={itemImageUrl(row.icon)} />
                        <span>{row.name}</span>
                      </span>
                      <span className="craft-price-cell">{sellDisplay(row, assetBaseUrl)}</span>
                      <span className="craft-price-cell">
                        {row.craftCostCopper == null ? (
                          'Unknown'
                        ) : (
                          <Price assetBaseUrl={assetBaseUrl} copper={row.craftCostCopper} />
                        )}
                      </span>
                      <span
                        className={
                          row.complete && row.profitCopper != null
                            ? 'craft-profit craft-price-cell'
                            : 'craft-incomplete craft-price-cell'
                        }
                      >
                        {row.complete && row.profitCopper != null ? (
                          <Price assetBaseUrl={assetBaseUrl} copper={row.profitCopper} />
                        ) : (
                          'Incomplete'
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
        <div className="craft-detail">
          {selected ? (
            <>
              <div className="craft-detail-head">
                <CraftIcon src={itemImageUrl(selected.icon)} lazy={false} />
                <div>
                  <h3>{selected.name}</h3>
                  {selected.recipes.map((recipe, index) => (
                    <p className="craft-station" key={`${recipe.itemId}-station-${index}`}>
                      {recipe.station ? `Crafted at ${recipe.station}` : recipe.title}
                      {recipe.storedCopies > 1 ? ` · stored ${recipe.storedCopies} times` : ''}
                    </p>
                  ))}
                </div>
              </div>
              <div className="craft-score">
                <div>
                  <span>Sell price</span>
                  <strong>
                    {selected.cannotSell
                      ? 'Cannot sell'
                      : (() => {
                          const sellQuotes = labeledSellQuotes(
                            selected.scrapedQuotes ?? [],
                            selected.sellPriceText,
                            selected.cannotSell,
                          )
                          if (sellQuotes.length === 0) {
                            return selected.sellValue != null ? (
                              <bdi className="figure">
                                <Price
                                  assetBaseUrl={assetBaseUrl}
                                  copper={selected.sellCopper ?? selected.sellValue}
                                />
                              </bdi>
                            ) : (
                              'Sell price unknown'
                            )
                          }
                          if (sellQuotes.length === 1 && sellQuotes[0]!.label === 'Sell price') {
                            return <Price assetBaseUrl={assetBaseUrl} copper={sellQuotes[0]!.copper} />
                          }
                          return (
                            <div className="craft-sell-quote-list">
                              {sellQuotes.map((quote) => (
                                <span className="craft-sell-quote" key={`${quote.label}-${quote.copper}`}>
                                  <span className="craft-fact-label">{quote.label}</span>{' '}
                                  <Price assetBaseUrl={assetBaseUrl} copper={quote.copper} />
                                </span>
                              ))}
                            </div>
                          )
                        })()}
                  </strong>
                </div>
                <div>
                  <span>Material cost to craft</span>
                  <strong>
                    {selected.craftCostCopper == null ? 'Price unknown' : <Price assetBaseUrl={assetBaseUrl} copper={selected.craftCostCopper} />}
                  </strong>
                </div>
                <InfoTip tip="Sell price minus material cost" className="craft-score-box">
                  <span className="craft-score-label">
                    Profit
                    <bdi className="info-mark" aria-hidden="true">
                      i
                    </bdi>
                  </span>
                  <strong>
                    {selected.complete && selected.profitCopper != null ? (
                      <Price assetBaseUrl={assetBaseUrl} copper={selected.profitCopper} />
                    ) : (
                      selected.status
                    )}
                  </strong>
                </InfoTip>
              </div>
              <ItemPriceReferenceLines selected={selected} assetBaseUrl={assetBaseUrl} />
              {selected.recipes.map((recipe, index) => (
                <div className="craft-recipe-block" key={`${recipe.itemId}-${index}`}>
                  {selected.recipes.length > 1 ? (
                    <p className="craft-station">
                      {recipe.station ? `Crafted at ${recipe.station}` : recipe.title}
                      {recipe.storedCopies > 1 ? ` · stored ${recipe.storedCopies} times` : ''}
                    </p>
                  ) : null}
                  {selected.recipeDetails[index] ? (
                    <RecipeCost
                      detail={selected.recipeDetails[index]!}
                      materialImageUrl={materialImageUrl}
                      materialItemId={materialItemId}
                      depth={0}
                      assetBaseUrl={assetBaseUrl}
                    />
                  ) : null}
                </div>
              ))}
            </>
          ) : (
            <p>No craftable items match this filter.</p>
          )}
        </div>
      </div>
    </section>
  )
}